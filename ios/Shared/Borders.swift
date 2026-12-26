import Foundation

/// Which entries are shown, and which country each disputed area belongs to, for the person's choices.
struct Borders {
    let atlas: Atlas
    let options: Options
    private(set) var shown: [Country] = []
    private(set) var children: [String: [String]] = [:]
    private var continents: [String: String] = [:]
    private let areas: [String: Area]

    init(atlas: Atlas, options: Options) {
        self.atlas = atlas
        self.options = options
        areas = Dictionary(uniqueKeysWithValues: atlas.rules.allAreas.map { ($0.id, $0) })
        for c in atlas.countries {
            if let o = atlas.rules.parts.contains(c.id) ? "GB" : owner(c.id) { children[o, default: []].append(c.id) }
            let base = atlas.rules.follow[c.id] ?? c.id
            continents[c.id] = atlas.rules.twoContinents[base].map { options.continents[base] ?? $0[0] } ?? c.continent
        }
        shown = atlas.countries.filter { owner($0.id) == nil && !($0.id == "GB" && options.ukNations) }
    }

    func choice(_ id: String) -> String {
        let a = areas[id]!
        return options.disputes[id].flatMap { a.choices.contains($0) ? $0 : nil } ?? a.choices[0]
    }

    func owner(_ id: String) -> String? {
        if id == "_WS" { return choice("EH") }
        if atlas.rules.kashmir[""]?[id] != nil { return atlas.rules.kashmir[choice("_KM")]?[id] }
        if id.hasPrefix("_") {
            guard areas[id] != nil else { return nil }
            let o = choice(id)
            return o == "GB" && options.ukNations ? "XSC" : o.isEmpty ? nil : o
        }
        if atlas.rules.parts.contains(id) { return options.ukNations ? nil : "GB" }
        guard areas[id] != nil else { return nil }
        let o = choice(id)
        return o == id ? nil : o
    }

    func visible(_ id: String) -> String {
        var id = id
        while let o = owner(id) { id = o }
        return id
    }

    func continent(_ c: Country) -> String { continents[c.id] ?? c.continent }

    /// The set a total is out of
    func counted(all: Bool) -> [Country] {
        all ? shown : atlas.countries.filter { ($0.isUN || $0.id == "VA" || $0.id == "PS") && ($0.id == "GB" || owner($0.id) == nil) }
    }

    func alphabet(all: Bool) -> [Country] {
        let set = counted(all: all)
        guard options.ukNations else { return set }
        let ids = Set(set.map(\.id))
        return shown.filter { atlas.rules.parts.contains($0.id) || ids.contains($0.id) }
    }
}
