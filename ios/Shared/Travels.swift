import Foundation

enum Status: String { case been, want }

struct Visit: Equatable {
    var status: Status
    var years: [Int] = []
    var note = ""
    var visits = 0 // set by the person, when more than one a year
}

struct SiteVisit: Equatable {
    var years: [Int] = []
    var country: String?
}

struct Goal: Equatable {
    var count = 50
    var year = Calendar.current.component(.year, from: .now) + 4
    var countsAll = false
}

struct Options: Equatable {
    var ukNations = false
    var disputes: [String: String] = [:]
    var continents: [String: String] = [:]
    var home = ""
    /// Off for people who would rather not count countries: no total, goal or share of the world
    var showsTotals = true
}

/// Everything a person has entered. Saved in the same format as the Android app's backups.
struct Travels: Equatable {
    var places: [String: Visit] = [:]
    var cities: [Int] = []
    var seen: [String] = []
    var wish: [String] = []
    var log: [String: SiteVisit] = [:]
    var goal = Goal()
    var options = Options()
    /// Android display settings, kept so they survive a round trip
    var prefs: [String: String] = [:]
    /// Dishes, animals and sights ticked off, such as "IN.masaladosa"
    var ticks: [String] = []
    /// Marks on places no longer listed
    var oldSeen: [String] = []
    var oldWish: [String] = []
    var oldLog: [String: SiteVisit] = [:]

    var trips: [Trip] = []

    var isEmpty: Bool { trips.isEmpty && places.isEmpty && cities.isEmpty && seen.isEmpty && wish.isEmpty }
}

enum BackupError: LocalizedError {
    case notBackup, newer
    var errorDescription: String? {
        switch self {
        case .notBackup: "That file is not a backup from this app."
        case .newer: "That backup is from a newer version. Update the app first."
        }
    }
}

extension Travels {
    func encoded() throws -> Data {
        func logs(_ all: [String: SiteVisit]) -> [String: Any] {
            all.mapValues { v in
                var o: [String: Any] = [:]
                if !v.years.isEmpty { o["y"] = v.years }
                if let c = v.country { o["c"] = c }
                return o
            }
        }
        var root: [String: Any] = [
            "app": "country-map", "v": trips.isEmpty ? 5 : 6,
            "places": places.mapValues { v -> [String: Any] in
                var o: [String: Any] = ["s": v.status.rawValue]
                if !v.years.isEmpty { o["y"] = v.years }
                if !v.note.isEmpty { o["n"] = v.note }
                if v.status == .been, v.visits > max(1, v.years.count) { o["t"] = v.visits }
                return o
            },
            "towns": cities, "seen": seen, "wish": wish, "log": logs(log),
            "goal": ["n": goal.count, "y": goal.year, "c": goal.countsAll ? "all" : "un"] as [String: Any],
            "opts": ["uk": options.ukNations ? 4 : 1, "d": options.disputes, "cont": options.continents, "home": options.home].merging(options.showsTotals ? [:] : ["nums": 0]) { a, _ in a } as [String: Any],
            "prefs": prefs,
        ]
        if !ticks.isEmpty { root["tick"] = ticks }
        if !trips.isEmpty { root["trips"] = trips.map(\.saved) }
        if !oldSeen.isEmpty || !oldWish.isEmpty { root["old"] = ["seen": oldSeen, "wish": oldWish, "log": logs(oldLog)] as [String: Any] }
        return try JSONSerialization.data(withJSONObject: root, options: [.sortedKeys])
    }

    /// Reads a backup from either app. `skipped` counts entries that are not in this app's lists.
    static func decode(_ data: Data, atlas: Atlas) throws -> (travels: Travels, skipped: Int) {
        guard let d = try? JSONSerialization.jsonObject(with: data) as? [String: Any], d["app"] as? String == "country-map",
              let rawPlaces = d["places"] as? [String: Any] else { throw BackupError.notBackup }
        if (d["v"] as? NSNumber)?.intValue ?? 0 > 6 { throw BackupError.newer }

        func years(_ v: Any?) -> [Int] {
            Array(Set((v as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue ?? Int("\($0)") }.filter { (1900...2100).contains($0) })).sorted()
        }
        func unique<T: Hashable>(_ list: [T]) -> [T] { var had = Set<T>(); return list.filter { had.insert($0).inserted } }
        func current(_ id: String) -> String { atlas.rules.renamed[id] ?? id }
        func isOld(_ id: String) -> Bool { id.wholeMatch(of: /[abgrw][a-z]{2,40}/) != nil && atlas.siteByID[current(id)] == nil }

        var t = Travels(), skipped = 0
        for (id, raw) in rawPlaces {
            guard atlas.countryByID[id] != nil, let v = raw as? [String: Any], let s = (v["s"] as? String).flatMap(Status.init) else { skipped += 1; continue }
            t.places[id] = Visit(status: s, years: years(v["y"]), note: String((v["n"] as? String ?? "").prefix(20000)), visits: min(999, max(0, (v["t"] as? NSNumber)?.intValue ?? 0)))
        }
        let towns = unique((d["towns"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue })
        t.cities = towns.filter { atlas.cityByID[$0] != nil }
        skipped += towns.count - t.cities.count

        let old = d["old"] as? [String: Any]
        func marks(_ key: String) -> (known: [String], old: [String]) {
            let now = d[key] as? [String] ?? [], was = old?[key] as? [String] ?? []
            let ids = unique(now.map(current))
            skipped += ids.filter { atlas.siteByID[$0] == nil && !isOld($0) }.count
            return (unique((now + was).map(current)).filter { atlas.siteByID[$0] != nil }, Array(unique((now + was).filter(isOld)).prefix(300)))
        }
        (t.seen, t.oldSeen) = marks("seen")
        (t.wish, t.oldWish) = marks("wish")
        t.wish.removeAll(where: t.seen.contains)

        let logs = (old?["log"] as? [String: Any] ?? [:]).merging(d["log"] as? [String: Any] ?? [:]) { $1 }
        for (key, raw) in logs {
            guard let v = raw as? [String: Any] else { continue }
            let country = (v["c"] as? String).flatMap { atlas.countryByID[$0] == nil ? nil : $0 }, id = current(key)
            if atlas.siteByID[id] != nil {
                guard t.seen.contains(id) || t.wish.contains(id) else { continue }
                let both = SiteVisit(years: Array(Set((t.log[id]?.years ?? []) + years(v["y"]))).sorted(), country: country ?? t.log[id]?.country)
                if !both.years.isEmpty || both.country != nil { t.log[id] = both }
            } else if t.oldSeen.contains(key) || t.oldWish.contains(key) {
                t.oldLog[key] = SiteVisit(years: years(v["y"]), country: country)
            }
        }

        if let g = d["goal"] as? [String: Any] {
            if let n = (g["n"] as? NSNumber)?.intValue, (1...260).contains(n) { t.goal.count = n }
            if let y = (g["y"] as? NSNumber)?.intValue, (2000...2100).contains(y) { t.goal.year = y }
            t.goal.countsAll = g["c"] as? String == "all"
        }
        if let o = d["opts"] as? [String: Any] {
            t.options.ukNations = (o["uk"] as? NSNumber)?.intValue == 4
            let picked = o["d"] as? [String: String] ?? [:]
            for area in atlas.rules.allAreas { if let c = picked[area.id], area.choices.contains(c) { t.options.disputes[area.id] = c } }
            // Aksai Chin used to follow Kashmir
            if t.options.disputes["_KM"] == "IN", picked["_KA"] == nil { t.options.disputes["_KA"] = "IN" }
            for (id, c) in o["cont"] as? [String: String] ?? [:] where atlas.rules.twoContinents[id]?.contains(c) == true { t.options.continents[id] = c }
            if let n = o["nums"] as? NSNumber, n.intValue == 0 { t.options.showsTotals = false }
            if let h = o["home"] as? String, atlas.countryByID[h] != nil { t.options.home = h }
        }
        t.ticks = Array(unique((d["tick"] as? [String] ?? []).filter { $0.wholeMatch(of: /[A-Z]{2,3}\.[a-z0-9]{1,60}/) != nil }).prefix(5000))
        t.trips = Trip.read(d["trips"], atlas: atlas)
        t.prefs = d["prefs"] as? [String: String] ?? [:]
        return (t, skipped)
    }
}
