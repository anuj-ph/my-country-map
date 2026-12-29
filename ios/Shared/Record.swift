import Foundation

/// Travels seen through the chosen borders: what has been visited, and how far along things are.
struct Record {
    let atlas: Atlas
    let borders: Borders
    let travels: Travels
    private let seen, wish: Set<String>

    init(atlas: Atlas, borders: Borders, travels: Travels) {
        self.atlas = atlas
        self.borders = borders
        self.travels = travels
        seen = Set(travels.seen)
        wish = Set(travels.wish)
    }

    static var thisYear: Int { Calendar.current.component(.year, from: .now) }

    /// Includes areas now shown as part of this entry
    func visit(_ id: String) -> Visit? {
        let own = travels.places[id]
        guard own?.status != .been, let kids = borders.children[id] else { return own }
        let all = kids.compactMap { travels.places[$0] }, been = all.filter { $0.status == .been }
        guard !been.isEmpty else { return own ?? all.first }
        return Visit(status: .been, years: Array(Set(been.flatMap(\.years))).sorted(), note: own?.note ?? "", visits: been.map(\.visits).max() ?? 0)
    }
    func status(_ id: String) -> Status? { visit(id)?.status }
    func siteStatus(_ id: String) -> Status? { seen.contains(id) ? .been : wish.contains(id) ? .want : nil }
    func firstYear(_ id: String) -> Int { visit(id)?.years.first ?? .max }
    // How well a country is known
    static let homeLevel = 5
    /// One visit for each year is the least there can be
    func fewestVisits(_ id: String) -> Int { max(1, visit(id)?.years.count ?? 0) }
    func visits(_ id: String) -> Int { status(id) == .been ? max(fewestVisits(id), visit(id)?.visits ?? 0) : 0 }
    /// 0 for a first visit up to 4, or 5 for home. Nil when the person has not been.
    func level(_ id: String) -> Int? {
        guard status(id) == .been else { return nil }
        let n = visits(id)
        return id == travels.options.home ? Record.homeLevel : atlas.rules.know.filter { n >= $0.visits }.count - 1
    }
    static func levelName(_ level: Int) -> String { level == homeLevel ? "Home" : Atlas.shared.rules.know[level].name }
    /// The countries been to more than once or twice, best known first
    var bestKnown: [Country] {
        struct Known { let country: Country; let level: Int; let visits: Int }
        var known: [Known] = []
        for c in been { if let l = level(c.id), l > 0 { known.append(Known(country: c, level: l, visits: visits(c.id))) } }
        known.sort { a, b in
            if a.level != b.level { return a.level > b.level }
            if a.visits != b.visits { return a.visits > b.visits }
            return a.country.name < b.country.name
        }
        return known.map(\.country)
    }

    /// The next year still ahead, or the first when all have passed
    func planYear(_ id: String) -> Int { visit(id)?.years.first { $0 >= Record.thisYear } ?? firstYear(id) }

    var counted: [Country] { borders.counted(all: travels.goal.countsAll) }
    var been: [Country] { counted.filter { status($0.id) == .been } }
    var wanted: [Country] { counted.filter { status($0.id) == .want } }
    var allBeen: [Country] { borders.shown.filter { status($0.id) == .been } }
    /// Antarctica always has a row, even when it is outside the count
    func counted(in continent: String) -> [Country] {
        let all = counted.filter { borders.continent($0) == continent }
        return all.isEmpty ? borders.shown.filter { $0.id == "AQ" } : all
    }

    func cities(in id: String) -> [City] { travels.cities.compactMap { atlas.cityByID[$0] }.filter { borders.visible($0.country) == id } }
    func countries(of s: Site) -> [String] { var had = Set<String>(); return s.countries.map(borders.visible).filter { had.insert($0).inserted } }
    /// The country a site counts for. Shared sites need one picked.
    func country(of s: Site) -> String? {
        let all = countries(of: s)
        if all.count == 1 { return all[0] }
        return travels.log[s.id]?.country.flatMap { all.contains($0) ? $0 : nil }
    }
    func place(of s: Site) -> String {
        if let p = atlas.rules.stepPlaces[s.id] { return p }
        let names = countries(of: s).compactMap { atlas.countryByID[$0]?.name }
        if names.count > 1, let c = country(of: s) { return atlas.countryByID[c]!.name }
        return names.count > 3 ? "\(names[0]) and \(names.count - 1) more" : names.joined(separator: ", ")
    }
    func siteYear(_ id: String) -> Int { travels.log[id]?.years.first ?? .max }

    // Collections
    func seenSites(_ set: String) -> [Site] { atlas.setByID[set]!.places.filter { seen.contains($0) && !atlas.rules.gone.contains($0) }.map { atlas.siteByID[$0]! } }
    func standing(_ set: String) -> Int { atlas.setByID[set]!.places.filter { !atlas.rules.gone.contains($0) }.count }
    func progress(_ s: PlaceSet) -> (done: Int, of: Int) { s.steps.isEmpty ? (seenSites(s.id).count, standing(s.id)) : (s.steps.filter(reached).count, s.steps.count) }

    /// Polar steps, easiest first. A later step counts the ones it passes.
    func reached(_ step: String) -> Bool {
        func got(_ id: String) -> Bool { seen.contains(id) }
        switch step {
        case "site": return !seenSites("arctic").isEmpty
        case "foot": return status("AQ") == .been
        case "r80": return got("r80") || got("rpole")
        case "rcircle": return got("rcircle") || reached("site") || reached("r80")
        case "acircle": return got("acircle") || got("apole")
        case "a60": return got("a60") || reached("foot") || reached("acircle")
        default: return got(step)
        }
    }
    func stepYear(_ step: String) -> Int {
        switch step {
        case "site": seenSites("arctic").map { siteYear($0.id) }.min() ?? .max
        case "foot": firstYear("AQ")
        default: siteYear(step)
        }
    }
    func stepName(_ step: String) -> String {
        step == "site" ? "Visited a UNESCO site above it" : step == "foot" ? "Set foot on the continent" : atlas.siteByID[step]!.name
    }
    func stepDetail(_ step: String) -> String {
        if step == "site" { let s = seenSites("arctic"); return s.isEmpty ? "Any of six, from Alta to Wrangel Island" : s.map(\.name).joined(separator: ", ") }
        if step == "foot" { return "Marks Antarctica as been" }
        return reached(step) && !seen.contains(step) ? "Counted with a later step" : atlas.rules.stepPlaces[step] ?? place(of: atlas.siteByID[step]!)
    }

    // Alphabet
    struct Letter: Identifiable { let id: String; let countries: [Country]; let status: Status? }
    var letters: [Letter] {
        let set = borders.alphabet(all: travels.goal.countsAll)
        return "ABCDEFGHIJKLMNOPQRSTUVWXYZ".map { l in
            let cs = set.filter { $0.search.first == Character(l.lowercased()) }
            return Letter(id: String(l), countries: cs, status: cs.contains { status($0.id) == .been } ? .been : cs.contains { status($0.id) == .want } ? .want : nil)
        }
    }
}
