import Foundation

struct Badge: Identifiable, Hashable {
    struct Level: Hashable { let need: Int; let tier: Int; let name: String }
    let id, group, unit: String
    let count, pool: Int
    let years: [Int]
    let levels: [Level]
    let art: String

    var reached: Int { levels.filter { count >= $0.need }.count }
    var current: Level? { reached == 0 ? nil : levels[reached - 1] }
    var next: Level? { levels.first { count < $0.need } }
    var fraction: Double { next.map { Double(count) / Double($0.need) } ?? 1 }
    func lowered(_ l: Level) -> String { id == "Countries" ? l.name : l.name.lowercased() }
    var summary: String { "\(count) so far" + (next.map { ", \(lowered($0)) at \($0.need)" } ?? "") }
    func earned(_ l: Level) -> Int? { years.contains(.max) || years.count < l.need ? nil : years[l.need - 1] }
    func needText(_ l: Level) -> String {
        let x = l.need
        if pool == 0 { return "\(x.formatted()) \(unit)" }
        if pool == 1 { return "The Great Pyramid, the last one standing" }
        if x == pool { return pool == 2 ? "Both \(unit)" : "All \(pool.formatted()) \(unit)" }
        return "Any \(x) of \(pool.formatted()) \(unit)"
    }
}

extension Record {
    static let badgeGroups = ["Atlas", "UNESCO", "Wonders", "Polar"]

    var badges: [Badge] {
        let small = Set(atlas.rules.small), been = been, shownBeen = allBeen, sites = seenSites("unesco")
        /// The first year for each part that has a visit
        func least(_ parts: [[Country]]) -> [Int] {
            parts.filter { !$0.isEmpty }.map { cs in cs.contains { firstYear($0.id) == .max } ? .max : cs.map { firstYear($0.id) }.min()! }
        }
        let continents = least(atlas.rules.continents.map { k in shownBeen.filter { borders.continent($0) == k && (k != "Antarctica" || $0.id == "AQ") } })
        let halves = least([shownBeen.filter { $0.lat > 0 }, shownBeen.filter { $0.lat < 0 }])
        let letters = letters, letterYears = least(letters.filter { $0.status == .been }.map { $0.countries.filter { status($0.id) == .been } })
        let homes = Dictionary(grouping: sites.filter { country(of: $0) != nil }) { country(of: $0)! }.values.map { $0.map { siteYear($0.id) }.min()! }
        let trail = Set(atlas.setByID["unesco"]!.places.flatMap { countries(of: atlas.siteByID[$0]!) }).count
        func marks(_ set: String) -> [Int] { seenSites(set).map { siteYear($0.id) } }

        func make(_ name: String, _ group: String, _ unit: String, _ years: [Int], _ start: [Int], pool: Int) -> Badge {
            Badge(id: name, group: group, unit: unit, count: years.count, pool: pool, years: years.sorted(), levels: climb(name, start, pool: pool), art: atlas.rules.art[name] ?? "")
        }
        var all = [
            make("Countries", "Atlas", "countries", been.map { firstYear($0.id) }, [], pool: counted.count),
            make("Continents", "Atlas", "continents", continents, [2, 4, 7], pool: 7),
            make("Cities", "Atlas", "cities", travels.cities.map { _ in .max }, [10, 50, 100], pool: 0),
            make("Small wonders", "Atlas", "tiny countries", been.filter { small.contains($0.id) }.map { firstYear($0.id) }, [1, 5, 10], pool: small.count),
            make("Both halves", "Atlas", "hemispheres", halves, [2], pool: 2),
            make("A to Z", "Atlas", "letters", letterYears, [5, 10, 15], pool: letters.filter { !$0.countries.isEmpty }.count),
            make("UNESCO World Heritage", "UNESCO", "UNESCO sites", marks("unesco"), [10, 50, 100], pool: standing("unesco")),
            make("Heritage trail", "UNESCO", "countries with a site", homes, [5, 10, 25], pool: trail),
        ]
        all += atlas.kinds.map { make($0.name, "UNESCO", "UNESCO sites", marks($0.id), [1, 10, 25], pool: standing($0.id)) }
        all += [("modern", [1, 4, 7]), ("natural", [1, 4, 7]), ("ancient", [1])].map { make(atlas.setByID[$0.0]!.name, "Wonders", "wonders", marks($0.0), $0.1, pool: standing($0.0)) }
        all += ["north", "south"].map { id in
            let s = atlas.setByID[id]!
            return make(s.name, "Polar", "steps", s.steps.filter(reached).map(stepYear), [1, 2, 3, 4], pool: s.steps.count)
        }
        return all
    }

    /// Bronze to gold are set for each badge. Platinum and titanium are spread between gold and the whole set.
    private func climb(_ name: String, _ start: [Int], pool: Int) -> [Badge.Level] {
        let end = pool == 0 ? 500 : pool, tiers = atlas.rules.tiers, astronaut = 7, diamond = 6
        if name == "Countries" {
            return atlas.rules.ranks.filter { $0.from < end }.map { .init(need: $0.from, tier: $0.tier, name: $0.name) } + [.init(need: end, tier: astronaut, name: tiers[astronaut])]
        }
        var steps = start.enumerated().map { ($1, $0 + 1) }.filter { $0.0 < end }
        if let (n, t) = steps.last {
            let gap = end - n, k = min(5 - t, gap - 1)
            let more = atlas.rules.hard[name] ?? (k > 0 ? (1...k).map { n + Int((Double(gap * $0) / Double(k + 1)).rounded(.up)) } : [])
            for (i, x) in more.enumerated() where x < end { steps.append((x, t + 1 + i)) }
        }
        steps.append((end, name == "UNESCO World Heritage" ? astronaut : diamond))
        return steps.map { .init(need: $0.0, tier: $0.1, name: tiers[$0.1]) }
    }
}
