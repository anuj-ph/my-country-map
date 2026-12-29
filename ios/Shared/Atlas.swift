import Foundation

struct Country: Identifiable, Hashable {
    let id, name, continent: String
    let isUN: Bool
    let lon, lat: Double
    let capital, localName: String
    let search: String

    var flag: String { Country.flag(id) }

    static func flag(_ id: String) -> String {
        let nations = ["XEN": "gbeng", "XSC": "gbsct", "XWA": "gbwls"]
        if let tag = nations[id] {
            let marks = tag.unicodeScalars.compactMap { Unicode.Scalar(0xE0000 + $0.value) } + [Unicode.Scalar(0xE007F)!]
            return "\u{1F3F4}" + String(String.UnicodeScalarView(marks))
        }
        let code = id == "XNI" ? "GB" : id
        if code.first == "X", code != "XK" { return "\u{1F3F3}\u{FE0F}" }
        return String(String.UnicodeScalarView(code.unicodeScalars.compactMap { Unicode.Scalar(127397 + $0.value) }))
    }
}

struct City: Identifiable, Hashable {
    let id: Int
    let name, country, region: String
    let lon, lat: Double
    let search: String
    var fullName: String { region.isEmpty ? name : "\(name), \(region)" }
}

struct Site: Identifiable, Hashable {
    let id, name: String
    let countries: [String]
    let lon, lat: Double
    let fame: Int
    let criteria: String
    let listed: Int
    let group, unescoName: String
    let icon: String
    let isNature: Bool
    var isUNESCO: Bool { id.first == "u" }
    var search: String
}

struct PlaceSet: Identifiable, Hashable {
    let id, name, detail, source: String
    let steps, places: [String]
    let isHidden: Bool
}

struct Area: Identifiable {
    let id, name: String
    let choices: [String]
}

struct Rules {
    let continents, parts, gone, small, tiers: [String]
    let special: [Area]
    let areas: [(name: String, list: [Area])]
    let twoContinents: [String: [String]]
    let follow: [String: String]
    let kashmir: [String: [String: String]]
    let renamed, reasons, roman, art, stepPlaces: [String: String]
    let oldNames: [(id: String, name: String)]
    let hard: [String: [Int]]
    let metals: [[String]]
    let homeMetal: [String]
    let know: [(visits: Int, name: String)]
    let ranks: [(from: Int, name: String, tier: Int)]
    let sources, lists, travelSources: [[String]]
    var allAreas: [Area] { areas.flatMap(\.list) + special }
}

/// The lists that ship with the app. Nothing here changes while it runs.
final class Atlas {
    static let shared = Atlas(bundle: .main)

    let countries: [Country]
    let countryByID: [String: Country]
    let cities: [City]
    let cityByID: [Int: City]
    let sites: [Site]
    let siteByID: [String: Site]
    let sets: [PlaceSet]
    let setByID: [String: PlaceSet]
    let rules: Rules
    let bundle: Bundle

    init(bundle: Bundle) {
        self.bundle = bundle
        func load<T>(_ name: String, as type: T.Type) -> T {
            let url = bundle.url(forResource: name, withExtension: "json")!
            return try! JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! T
        }
        func num(_ v: Any) -> Double { (v as! NSNumber).doubleValue }

        let r = load("rules", as: [String: Any].self)
        func area(_ v: Any) -> Area { let a = v as! [Any]; return Area(id: a[0] as! String, name: a[1] as! String, choices: a[2] as! [String]) }
        let renamed = r["renamed"] as! [String: [String]]
        rules = Rules(
            continents: r["continents"] as! [String], parts: r["parts"] as! [String], gone: r["gone"] as! [String], small: r["small"] as! [String], tiers: r["tiers"] as! [String],
            special: (r["special"] as! [Any]).map(area),
            areas: (r["areas"] as! [[String: Any]]).map { ($0["name"] as! String, ($0["list"] as! [Any]).map(area)) },
            twoContinents: r["twoContinents"] as! [String: [String]], follow: r["follow"] as! [String: String], kashmir: r["kashmir"] as! [String: [String: String]],
            renamed: renamed.mapValues { $0[0] }, reasons: r["reasons"] as! [String: String], roman: r["roman"] as! [String: String], art: r["art"] as! [String: String], stepPlaces: r["where"] as! [String: String],
            oldNames: renamed.values.map { ($0[0], $0[1]) }, hard: r["hard"] as! [String: [Int]], metals: r["metals"] as! [[String]], homeMetal: r["homeMetal"] as! [String],
            know: (r["know"] as! [[String: Any]]).map { (Int(num($0["visits"]!)), $0["name"] as! String) },
            ranks: (r["ranks"] as! [[String: Any]]).map { (Int(num($0["from"]!)), $0["name"] as! String, Int(num($0["tier"]!))) },
            sources: r["sources"] as! [[String]], lists: r["lists"] as! [[String]], travelSources: r["travelSources"] as? [[String]] ?? [])

        countries = load("countries", as: [[String: Any]].self).map { c in
            let ll = c["ll"] as! [Any], name = c["name"] as! String
            return Country(id: c["id"] as! String, name: name, continent: c["cont"] as! String, isUN: num(c["un"]!) != 0, lon: num(ll[0]), lat: num(ll[1]),
                           capital: c["cap"] as? String ?? "", localName: c["nat"] as? String ?? "", search: name.plain)
        }
        countryByID = Dictionary(uniqueKeysWithValues: countries.map { ($0.id, $0) })

        cities = load("cities", as: [[Any]].self).map { c in
            let name = c[1] as! String
            return City(id: (c[0] as! NSNumber).intValue, name: name, country: c[2] as! String, region: c.count > 5 ? c[5] as? String ?? "" : "", lon: num(c[3]), lat: num(c[4]), search: name.plain)
        }
        cityByID = Dictionary(uniqueKeysWithValues: cities.map { ($0.id, $0) })

        let icons = load("icons", as: [String: [Any]].self)
        var also: [String: String] = [:]
        for (id, name) in rules.oldNames { also[id, default: ""] += " " + name }
        sites = load("places", as: [[Any]].self).map { p in
            func text(_ i: Int) -> String { p.count > i ? p[i] as? String ?? "" : "" }
            let id = p[0] as! String, name = p[1] as! String, icon = icons[id]!
            return Site(id: id, name: name, countries: p[2] as! [String], lon: num(p[3]), lat: num(p[4]), fame: p.count > 6 ? (p[6] as? NSNumber)?.intValue ?? 0 : 0,
                        criteria: text(7), listed: p.count > 8 ? (p[8] as? NSNumber)?.intValue ?? 0 : 0, group: text(9), unescoName: text(10),
                        icon: icon[0] as! String, isNature: num(icon[1]) != 0, search: "\(name) \(text(10))\(also[id] ?? "")".plain)
        }
        siteByID = Dictionary(uniqueKeysWithValues: sites.map { ($0.id, $0) })

        sets = (r["sets"] as! [[String: Any]]).map {
            PlaceSet(id: $0["id"] as! String, name: $0["name"] as! String, detail: $0["sub"] as? String ?? "", source: $0["src"] as? String ?? "",
                     steps: $0["steps"] as? [String] ?? [], places: $0["places"] as! [String], isHidden: $0["hidden"] as! Bool)
        }
        setByID = Dictionary(uniqueKeysWithValues: sets.map { ($0.id, $0) })
    }

    /// Kinds of UNESCO site, such as Wildlife
    lazy var kinds: [PlaceSet] = sets.filter { $0.id.hasPrefix("cat") }
    lazy var kindMembers: [String: Set<String>] = Dictionary(uniqueKeysWithValues: kinds.map { ($0.id, Set($0.places)) })
    func kindText(_ s: Site) -> String {
        kinds.filter { kindMembers[$0.id]!.contains(s.id) }.enumerated().map { $0 == 0 ? $1.name : $1.name.lowercased() }.formatted(.list(type: .and))
    }

    /// Summary, article title, [photo, page, author, licence]
    private lazy var info: [String: [Any]] = {
        guard let url = bundle.url(forResource: "info", withExtension: "json"), let d = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: [Any]] ?? [:]
    }()
    func summary(_ id: String) -> (text: String, article: String?, photo: [String])? {
        guard let i = info[id], let text = i.first as? String else { return nil }
        return (text, i.count > 1 ? i[1] as? String : nil, i.count > 2 ? i[2] as? [String] ?? [] : [])
    }
}

extension String {
    /// Lower case without accents, for searching
    var plain: String { folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en")).lowercased() }
}

extension Int {
    func of(_ one: String, _ many: String) -> String { "\(formatted()) \(self == 1 ? one : many)" }
}
