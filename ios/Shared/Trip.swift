import Foundation

/// How someone got to a stop. The names match the Android app's backups.
enum Way: String, CaseIterable, Identifiable {
    case plane, train, car, bus, boat, bike, walk
    var id: Self { self }
    var name: String { rawValue.capitalized }
    var symbol: String {
        switch self {
        case .plane: "airplane"
        case .train: "tram.fill"
        case .car: "car.fill"
        case .bus: "bus.fill"
        case .boat: "ferry.fill"
        case .bike: "bicycle"
        case .walk: "figure.walk"
        }
    }
}

struct Stop: Equatable, Identifiable {
    let id = UUID()
    var name: String
    var lon, lat: Double
    var country = ""
    /// The city's number or the place's code in this app's lists, kept as text. A city's starts with #.
    var place = ""
    var way: Way?
    /// Photos added on Android, kept so they survive a round trip
    var pictures: [String] = []

    static func == (a: Stop, b: Stop) -> Bool {
        a.name == b.name && a.lon == b.lon && a.lat == b.lat && a.country == b.country && a.place == b.place && a.way == b.way && a.pictures == b.pictures
    }
    var cityID: Int? { place.hasPrefix("#") ? Int(place.dropFirst()) : nil }

    func km(to o: Stop) -> Double {
        let r = Double.pi / 180, a = pow(sin((o.lat - lat) * r / 2), 2) + cos(lat * r) * cos(o.lat * r) * pow(sin((o.lon - lon) * r / 2), 2)
        return 12742 * asin(min(1, a.squareRoot()))
    }
    /// Far: a flight. Next door: on foot. Otherwise a car.
    func guess(from o: Stop) -> Way { let d = km(to: o); return d > 700 ? .plane : d < 3.5 ? .walk : country != o.country && d > 250 ? .plane : .car }
}

/// A trip: a name, dates as 2026-12-20, and stops in order
struct Trip: Equatable, Identifiable {
    var id = Trip.newID()
    var name = ""
    var from = "", to = ""
    var year = 0
    var stops: [Stop] = []

    static func newID() -> String { String(UUID().uuidString.lowercased().filter { $0 != "-" }.prefix(12)) }
    var title: String { name.isEmpty ? "My trip" : name }
    var km: Double { zip(stops, stops.dropFirst()).reduce(0) { $0 + $1.0.km(to: $1.1) } }
    var countries: [String] { var had = Set<String>(); return stops.map(\.country).filter { !$0.isEmpty && had.insert($0).inserted } }
    /// Newest first
    var order: String { !from.isEmpty ? from : !to.isEmpty ? to : year > 0 ? String(year) : "" }

    var when: String {
        let a = Trip.date(from), b = Trip.date(to)
        if let a, let b { return a == b ? Trip.say(a) : "\(Trip.say(a)) to \(Trip.say(b))" }
        if let a { return "From \(Trip.say(a))" }
        if let b { return "Until \(Trip.say(b))" }
        return year > 0 ? String(year) : ""
    }
    var way: String {
        guard let first = stops.first, let last = stops.last else { return "No stops yet" }
        if stops.count == 1 { return first.name }
        return first.name == last.name && stops.count > 2 ? "\(first.name) and back, by way of \(stops[stops.count / 2].name)" : "\(first.name) to \(last.name)"
    }

    private static let format: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "UTC"); f.dateFormat = "yyyy-MM-dd"; f.isLenient = false
        return f
    }()
    private static let words: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB"); f.timeZone = TimeZone(identifier: "UTC"); f.dateFormat = "d MMM yyyy"
        return f
    }()
    static func date(_ t: String) -> Date? { t.count == 10 ? format.date(from: t) : nil }
    static func text(_ d: Date) -> String { format.string(from: d) }
    static func say(_ d: Date) -> String { words.string(from: d) }

    // MARK: Backups, in the Android app's format

    var saved: [String: Any] {
        var o: [String: Any] = ["id": id, "name": name]
        if !from.isEmpty { o["from"] = from }
        if !to.isEmpty { o["to"] = to }
        let y = Int(order.prefix(4)) ?? 0
        if y > 0 { o["y"] = y }
        o["stops"] = stops.enumerated().map { i, s -> [String: Any] in
            var q: [String: Any] = ["n": s.name, "at": [s.lon, s.lat], "c": s.country, "pics": s.pictures]
            if let n = s.cityID { q["id"] = n } else { q["id"] = s.place }
            if let w = s.way ?? (i > 0 ? .plane : nil) { q["by"] = w.rawValue }
            return q
        }
        return o
    }

    static func read(_ raw: Any?, atlas: Atlas) -> [Trip] {
        var had = Set<String>()
        return (raw as? [Any] ?? []).compactMap { $0 as? [String: Any] }.prefix(200).map { d in
            var t = Trip()
            if let id = d["id"] as? String, id.wholeMatch(of: /\w{1,24}/) != nil { t.id = id }
            if !had.insert(t.id).inserted { t.id = newID(); had.insert(t.id) }
            t.name = String((d["name"] as? String ?? "").prefix(60))
            func day(_ k: String) -> String { let v = d[k] as? String ?? ""; return date(v).map { text($0) == v } == true ? v : "" }
            t.from = day("from")
            t.to = day("to")
            if !t.from.isEmpty, !t.to.isEmpty, t.to < t.from { t.to = "" }
            if t.from.isEmpty, t.to.isEmpty, let y = (d["y"] as? NSNumber)?.intValue, (1900...2100).contains(y) { t.year = y }
            for q in (d["stops"] as? [Any] ?? []).compactMap({ $0 as? [String: Any] }) {
                guard t.stops.count < 200, let n = q["n"] as? String, let at = q["at"] as? [NSNumber], at.count == 2, abs(at[0].doubleValue) <= 180, abs(at[1].doubleValue) <= 90 else { continue }
                var s = Stop(name: String(n.prefix(60)), lon: at[0].doubleValue, lat: at[1].doubleValue)
                if let c = q["c"] as? String, atlas.countryByID[c] != nil || c.wholeMatch(of: /_[A-Z]{2}/) != nil { s.country = c }
                if let i = q["id"] as? String { s.place = i } else if let i = q["id"] as? NSNumber { s.place = "#\(i.intValue)" }
                s.way = (q["by"] as? String).flatMap(Way.init) ?? (t.stops.isEmpty ? nil : .plane)
                s.pictures = Array((q["pics"] as? [String] ?? []).prefix(12))
                t.stops.append(s)
            }
            return t
        }
    }
}
