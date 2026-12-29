import Foundation

struct FoundPlace: Identifiable, Hashable {
    let id: Int
    let name, country, kind: String
    let lon, lat: Double
    let weight: Int
}

/// 700,000 towns, islands, beaches and sights, searched on the phone. The same file as the Android app's.
actor PlaceBook {
    static let shared = PlaceBook()
    private struct Book {
        let count: Int
        let text: Data
        let starts: [Int32]
        /// Plain letters, each name on its own line, with a line break before the first
        let plain: [UInt8]
        let plainStarts: [Int32]
        let rows: Data
        let groups: [(country: String, first: Int)]
        let kinds: [String]
    }
    private var book: Book?
    private var tried = false

    /// Small letters without accents or apostrophes, one space for anything else
    static func fold(_ s: String) -> String {
        let swaps: [Character: String] = ["ø": "o", "ł": "l", "đ": "d", "ß": "ss", "æ": "ae", "œ": "oe", "ð": "d", "þ": "th", "ı": "i"]
        var out = "", gap = false
        for c in s.lowercased().folding(options: .diacriticInsensitive, locale: Locale(identifier: "en_US_POSIX")) {
            if "'’‘ʻʼ`´′ʿʾ".contains(c) { continue }
            let t = swaps[c] ?? String(c)
            if t.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber) }) { if gap, !out.isEmpty { out += " " }; gap = false; out += t } else { gap = true }
        }
        return out
    }

    private static func unzip(_ d: Data) -> Data? {
        guard d.count > 18, d[0] == 0x1f, d[1] == 0x8b else { return nil }
        let flags = d[3]
        var at = 10
        if flags & 4 != 0 { at += 2 + Int(d[at]) + Int(d[at + 1]) << 8 }
        if flags & 8 != 0 { while d[at] != 0 { at += 1 }; at += 1 }
        if flags & 16 != 0 { while d[at] != 0 { at += 1 }; at += 1 }
        if flags & 2 != 0 { at += 2 }
        return try? (Data(d[at...]) as NSData).decompressed(using: .zlib) as Data
    }

    private func open() -> Book? {
        if tried { return book }
        tried = true
        guard let url = Bundle.main.url(forResource: "places-big", withExtension: "bin"), let zipped = try? Data(contentsOf: url), let d = PlaceBook.unzip(zipped) else { return nil }
        func number(_ i: Int) -> Int { (0..<4).reduce(0) { $0 | Int(d[i * 4 + $1]) << (8 * $1) } }
        let n = number(0), h = number(1), t = number(2)
        guard let head = try? JSONSerialization.jsonObject(with: d.subdata(in: 12..<(12 + h))) as? [String: Any], let rawGroups = head["groups"] as? [[Any]] else { return nil }
        let text = d.subdata(in: (12 + h)..<(12 + h + t)), rows = d.subdata(in: (12 + h + t)..<(12 + h + t + 6 * n))
        var groups: [(String, Int)] = [], first = 0
        for g in rawGroups { groups.append((g[0] as? String ?? "", first)); first += (g[2] as? NSNumber)?.intValue ?? 0 }
        var starts: [Int32] = [], plainStarts: [Int32] = [], plain: [UInt8] = [10]
        starts.reserveCapacity(n + 1); plainStarts.reserveCapacity(n + 1); plain.reserveCapacity(t + 1)
        text.withUnsafeBytes { (b: UnsafeRawBufferPointer) in
            var i = 0
            while starts.count < n {
                let begin = i
                var ascii = true
                while i < t, b[i] != 10 { if b[i] > 127 { ascii = false }; i += 1 }
                starts.append(Int32(begin)); plainStarts.append(Int32(plain.count))
                if ascii {
                    var gap = false, any = false
                    for j in begin..<i {
                        var c = b[j]
                        if c == 39 || c == 96 { continue }
                        if c >= 65, c <= 90 { c += 32 }
                        if (c >= 97 && c <= 122) || (c >= 48 && c <= 57) { if gap, any { plain.append(32) }; gap = false; any = true; plain.append(c) } else { gap = true }
                    }
                } else { plain.append(contentsOf: PlaceBook.fold(String(decoding: b[begin..<i], as: UTF8.self)).utf8) }
                plain.append(10)
                i += 1
            }
        }
        starts.append(Int32(t + 1)); plainStarts.append(Int32(plain.count))
        let made = Book(count: n, text: text, starts: starts, plain: plain, plainStarts: plainStarts, rows: rows, groups: groups.map { (country: $0.0, first: $0.1) }, kinds: head["kinds"] as? [String] ?? [])
        book = made
        return made
    }

    private static func line(_ starts: [Int32], _ p: Int) -> Int {
        var a = 0, b = starts.count - 1
        while b - a > 1 { let m = (a + b) / 2; if Int(starts[m]) <= p { a = m } else { b = m } }
        return a
    }
    private static func place(_ b: Book, _ i: Int) -> FoundPlace {
        func v(_ k: Int) -> Int { Int(b.rows[b.rows.startIndex + k * b.count + i]) }
        var lo = 0, hi = b.groups.count
        while hi - lo > 1 { let m = (lo + hi) / 2; if b.groups[m].first <= i { lo = m } else { hi = m } }
        let s = b.text.startIndex, name = String(decoding: b.text[(s + Int(b.starts[i]))..<(s + Int(b.starts[i + 1]) - 1)], as: UTF8.self), k = v(4)
        return FoundPlace(id: i, name: name, country: b.groups[lo].country, kind: k < b.kinds.count ? b.kinds[k] : "", lon: Double(v(0) + v(1) * 256) / 180 - 180, lat: Double(v(2) + v(3) * 256) / 360 - 90, weight: v(5) * 4)
    }

    private struct Hit { let place: FoundPlace; let score: Double; let whole: Bool }

    private func seek(_ b: Book, _ words: String, near: FoundPlace? = nil, limit: Int = 14) -> [Hit] {
        let q = Array(PlaceBook.fold(words).utf8)
        guard q.count >= 2 else { return [] }
        var hits: [Int: Double] = [:]
        b.plain.withUnsafeBufferPointer { p in
            func scan(_ lead: UInt8, _ whole: Double, _ part: Double) {
                let needle: [UInt8] = [lead] + q
                var from = 0, seen = 0
                while seen < 40000, from < p.count, let found = memmem(p.baseAddress! + from, p.count - from, needle, needle.count) {
                    let at = UnsafeRawPointer(found) - UnsafeRawPointer(p.baseAddress!), after = p[at + needle.count]
                    let isWhole = after == 10 || (lead == 32 && after == 32)
                    if isWhole || q.count > 2 { let i = PlaceBook.line(b.plainStarts, at + 1); hits[i] = max(hits[i] ?? 0, isWhole ? whole : part) }
                    from = at + needle.count
                    seen += 1
                }
            }
            scan(10, 170, 100)
            if q.count > 2 { scan(32, 85, 55) }
        }
        let rows = b.rows, base = rows.startIndex + 5 * b.count
        let rough = hits.map { (i: $0.key, score: $0.value + Double(rows[base + $0.key]) * 2, whole: $0.value >= 160) }.sorted { $0.score > $1.score }
        var out: [Hit] = []
        for r in rough {
            let at = PlaceBook.place(b, r.i)
            if let near { let d = PlaceBook.km(at, near); if d > 120 { continue }; out.append(Hit(place: at, score: r.score + 60 * (1 - d / 120), whole: r.whole)) } else { out.append(Hit(place: at, score: r.score, whole: r.whole)) }
            if out.count >= limit { break }
        }
        return out.sorted { $0.score > $1.score }
    }
    private static func km(_ a: FoundPlace, _ b: FoundPlace) -> Double { Stop(name: "", lon: a.lon, lat: a.lat).km(to: Stop(name: "", lon: b.lon, lat: b.lat)) }

    /// The app's own cities are not in the big file. They come first when well known, as in the web app.
    private var towns: [(plain: String, place: FoundPlace)] = []
    private func seekTowns(_ words: String, _ cities: [City], near: FoundPlace? = nil) -> [Hit] {
        if towns.count != cities.count {
            towns = cities.enumerated().map { i, c in (PlaceBook.fold(c.name), FoundPlace(id: -c.id, name: c.name, country: c.country, kind: c.region, lon: c.lon, lat: c.lat, weight: 115 - min(50, i / 30))) }
        }
        let q = PlaceBook.fold(words)
        guard q.count >= 2 else { return [] }
        var out: [Hit] = []
        for t in towns {
            var score = 0.0
            if t.plain == q { score = 170 } else if q.count < 3 { continue } else if t.plain.hasPrefix(q) { score = 100 } else if t.plain.contains(" " + q) { score = 55 } else { continue }
            let whole = score == 170
            score += Double(t.place.weight)
            if let near { let d = PlaceBook.km(t.place, near); if d > 120 { continue }; score += 60 * (1 - d / 120) }
            out.append(Hit(place: t.place, score: score, whole: whole))
        }
        return Array(out.sorted { $0.score > $1.score }.prefix(14))
    }

    /// Finds places by name. "papaya beach el nido" or "santa cruz bolivia": the last words can say where. lands: plain country names and their codes.
    func search(_ words: String, cities: [City] = [], lands: [String: String] = [:]) -> [FoundPlace] {
        guard let b = open() else { return seekTowns(words, cities).map(\.place) }
        func both(_ w: String, near: FoundPlace? = nil, limit: Int = 14) -> [Hit] { (seek(b, w, near: near, limit: limit) + seekTowns(w, cities, near: near)).sorted { $0.score > $1.score } }
        let all = both(words), parts = PlaceBook.fold(words).split(separator: " ").map(String.init)
        if all.contains(where: \.whole) || all.count > 3 || parts.count < 2 { return Array(all.map(\.place).prefix(20)) }
        for i in stride(from: parts.count - 1, to: 0, by: -1) {
            let place = parts[i...].joined(separator: " ")
            var name = Array(parts[..<i])
            if name.count > 1, let last = name.last, ["in", "near", "at"].contains(last) { name.removeLast() }
            let what = name.joined(separator: " ")
            var got: [Hit] = []
            if let land = lands[place] { got = both(what, limit: 400).filter { $0.place.country == land } } else if let near = both(place).first(where: \.whole)?.place { got = both(what, near: near) }
            if !got.isEmpty { return Array((got.map(\.place) + all.map(\.place).filter { p in !got.contains { $0.place.id == p.id } }).prefix(20)) }
        }
        return all.map(\.place)
    }
}
