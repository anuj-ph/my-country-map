import SwiftUI

/// What travellers want to know about a country. The words are the Android app's data/travel.json.
final class TravelBook {
    static let shared = TravelBook()
    struct Thing: Identifiable { let key, name, note, site: String; var id: String { key } }
    struct Page {
        let currency, calling, side, emergency, note, languages, languagesNote, plugs, volts, water, tipping, home, months, monthsPlace: String
        let speaks: [String]
        let sights, animals, food: [Thing]
    }
    struct Language { let name: String; let phrases: [(text: String, sound: String)?] }
    private(set) var pages: [String: Page] = [:]
    private(set) var languages: [String: Language] = [:]

    private init() {
        guard let url = Bundle.main.url(forResource: "travel", withExtension: "json"), let d = try? Data(contentsOf: url),
              let root = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        for (id, raw) in root["c"] as? [String: [String: Any]] ?? [:] {
            func text(_ k: String) -> String { raw[k] as? String ?? "" }
            func things(_ k: String) -> [Thing] { (raw[k] as? [[String]] ?? []).map { Thing(key: "\(id).\(TravelBook.slug($0[0]))", name: $0[0], note: $0.count > 1 ? $0[1] : "", site: $0.count > 2 ? $0[2] : "") } }
            let of = raw["of"] as? [String] ?? []
            pages[id] = Page(currency: text("cur"), calling: text("call"), side: text("side"), emergency: text("sos"), note: text("note"), languages: of.first ?? "", languagesNote: of.count > 1 ? of[1] : "", plugs: text("pl"), volts: text("v"), water: text("w"), tipping: text("tip"), home: text("buy"), months: text("wh"), monthsPlace: text("wp"),
                             speaks: raw["sp"] as? [String] ?? [], sights: things("see"), animals: things("wild"), food: things("eat"))
        }
        for (code, raw) in root["l"] as? [String: [Any]] ?? [:] {
            languages[code] = Language(name: raw.first as? String ?? "", phrases: raw.dropFirst().map { v in
                if let t = v as? String { return (t, "") }
                if let t = v as? [String], t.count > 1 { return (t[0], t[1]) }
                return nil
            })
        }
    }

    static func slug(_ s: String) -> String {
        let swaps: [Character: String] = ["ø": "o", "đ": "d", "ł": "l", "ı": "i", "æ": "ae", "ß": "ss", "þ": "th", "ð": "d", "&": "and"]
        let marks = CharacterSet(charactersIn: "\u{300}"..."\u{36f}")
        let bare = String(String.UnicodeScalarView(s.decomposedStringWithCanonicalMapping.unicodeScalars.filter { !marks.contains($0) })).lowercased()
        return String(bare.map { swaps[$0] ?? String($0) }.joined().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }.prefix(60))
    }

    static let says = ["Hello", "Thank you", "Delicious", "Cheers", "Goodbye", "Please", "Yes", "No", "Excuse me", "Sorry", "Good morning", "Good night", "How are you?", "My name is…", "Nice to meet you", "Do you speak English?", "I don’t understand", "Please write it down", "Where is…?", "Toilet", "Train station", "Airport", "Left", "Right", "Please stop here", "Please take me here", "Water", "The menu, please", "The bill, please", "I don’t eat meat", "Not spicy", "I’m allergic to…", "How much is it?", "Too expensive", "I’ll take this one", "Can I pay by card?", "Help!", "Please call a doctor", "Please call the police", "I’m lost"]
    static let groups: [(name: String, range: Range<Int>)] = [("", 0..<4), ("Basics", 4..<12), ("Talking", 12..<18), ("Getting around", 18..<26), ("Eating", 26..<32), ("Shopping", 32..<36), ("Emergencies", 36..<40)]
    static let tips = ["n": "Not expected", "r": "Round up the bill", "s": "Small tips welcome", "t": "About 10%, if you like", "10": "About 10%", "15": "About 15%", "u": "15 to 20%", "i": "Often on the bill"]

    /// "Best: April to May and October"
    static func best(_ w: String) -> String {
        let on = w.map { $0 == "2" }, names = DateFormatter().standaloneMonthSymbols ?? []
        guard on.count == 12, names.count == 12, on.contains(true) else { return "" }
        if !on.contains(false) { return "Good all year" }
        let start = (0..<12).first { on[$0] && !on[($0 + 11) % 12] }!
        var runs: [(Int, Int)] = []
        for k in 0..<12 {
            let i = (start + k) % 12
            guard on[i] else { continue }
            if let last = runs.last, (last.1 + 1) % 12 == i { runs[runs.count - 1].1 = i } else { runs.append((i, i)) }
        }
        let words = runs.map { a, b in a == b ? names[a] : "\(names[a]) \((a + 1) % 12 == b ? "and" : "to") \(names[b])" }
        return "Best: " + (words.count > 1 ? words.dropLast().joined(separator: ", ") + " and " + words.last! : words[0])
    }
}

/// The sections under the note on a country's page
struct TravelSections: View {
    @Environment(Store.self) private var store
    let country: Country
    @AppStorage("phraseLanguages") private var picked = ""
    @State private var showsAll = false

    var body: some View {
        if let p = TravelBook.shared.pages[country.id] {
            Section {
                fact("Capital", country.capital)
                fact("Currency", p.currency)
                fact(p.languages.contains(",") ? "Official languages" : "Official language", p.languages, p.languagesNote)
            } header: { Text("Vital facts") }
            if p.months.count == 12 { months(p) }
            things("Major attractions", "seen", p.sights)
            things("Native animals", "spotted", p.animals)
            things(country.id == "AQ" ? "On board" : "Local food", "tried", p.food)
            phrases(p)
            Section {
                fact("Plugs", p.plugs.isEmpty ? "" : "\(p.plugs), \(p.volts) V")
                fact("Tap water", p.water == "T" ? "Safe in cities" : p.water == "B" ? "Drink bottled or boiled" : "")
                fact("Tipping", TravelBook.tips[p.tipping] ?? "")
                fact("Cars drive", country.id == "AQ" ? "" : p.side == "l" ? "On the left" : "On the right")
                fact("Calling code", p.calling)
                fact("Emergencies", p.emergency, p.note)
            } header: { Text("Good to know") }
            if !p.home.isEmpty { Section("Bring home") { Text(p.home) } }
            Section {} footer: { Text("Details can change, so check official travel advice before you go. The sources are in Settings.") }
        }
    }

    @ViewBuilder private func fact(_ name: String, _ value: String, _ more: String = "") -> some View {
        if !value.isEmpty {
            LabeledContent(name) { VStack(alignment: .trailing, spacing: 2) { Text(value).foregroundStyle(Color.primary); if !more.isEmpty { Text(more).font(.footnote).foregroundStyle(.secondary) } }.multilineTextAlignment(.trailing) }
        }
    }

    private func months(_ p: TravelBook.Page) -> some View {
        let rate = Array(p.months), names = DateFormatter().standaloneMonthSymbols ?? []
        return Section {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 3) {
                    ForEach(0..<12, id: \.self) { i in
                        VStack(spacing: 4) {
                            RoundedRectangle(cornerRadius: 7).fill(rate[i] == "2" ? Color(hex: "#2fbf87") : rate[i] == "1" ? Color(hex: "#ffc93c") : Color(.tertiarySystemFill)).frame(height: 28)
                            Text(names.count == 12 ? String(names[i].prefix(1)) : "").font(.caption2).foregroundStyle(.secondary)
                        }
                    }
                }
                .accessibilityHidden(true)
                Text(TravelBook.best(p.months))
                Text("Green is best, yellow is okay and grey is less good.").font(.footnote).foregroundStyle(.secondary)
            }
            .padding(.vertical, 4)
        } header: { Text("When to visit") } footer: {
            Text(country.id == "AQ" ? "The months ships sail there." : "By usual temperature and rain\(p.monthsPlace.isEmpty || p.monthsPlace == "whole country" ? " across the country" : " in \(p.monthsPlace)"), 1991 to 2020. Storm seasons and holidays aren’t counted. Data: World Bank climate portal and Wikipedia.")
        }
    }

    @ViewBuilder private func things(_ title: String, _ done: String, _ all: [TravelBook.Thing]) -> some View {
        if !all.isEmpty {
            Section {
                ForEach(all) { t in
                    let site = store.atlas.siteByID[t.site], on = site.map { store.record.siteStatus($0.id) == .been } ?? store.travels.ticks.contains(t.key)
                    HStack(spacing: 12) {
                        let words = VStack(alignment: .leading, spacing: 2) { Text(t.name).font(.body.weight(.medium)); Text(t.note).font(.subheadline).foregroundStyle(.secondary) }
                        if let site { NavigationLink(value: site) { words } } else { words; Spacer(minLength: 0) }
                        Button { if let site { store.setSite(site, on ? nil : .been) } else { store.toggleTick(t.key) } } label: {
                            Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(on ? AnyShapeStyle(Color.been) : AnyShapeStyle(.tertiary))
                        }
                        .buttonStyle(.borderless).accessibilityLabel("\(t.name), \(done)").accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
            } header: {
                HStack { Text(title); Spacer(); Text("\(all.filter { t in store.atlas.siteByID[t.site].map { store.record.siteStatus($0.id) == .been } ?? store.travels.ticks.contains(t.key) }.count) of \(all.count) \(done)") }
            }
        }
    }

    // MARK: Phrases

    private var choices: [String: String] {
        var out: [String: String] = [:]
        for part in picked.split(separator: ",") { let p = part.split(separator: ":"); if p.count == 2 { out[String(p[0])] = String(p[1]) } }
        return out
    }
    private func choose(_ code: String) { var c = choices; c[country.id] = code; picked = c.map { "\($0.key):\($0.value)" }.sorted().joined(separator: ",") }

    @ViewBuilder private func phrases(_ p: TravelBook.Page) -> some View {
        let book = TravelBook.shared, all = p.speaks.filter { book.languages[$0] != nil }
        if let first = all.first {
            let code = choices[country.id].flatMap { all.contains($0) ? $0 : nil } ?? first, language = book.languages[code]!
            Section {
                if all.count > 1 {
                    Picker("Language", selection: Binding(get: { code }, set: choose)) { ForEach(all, id: \.self) { Text(book.languages[$0]!.name).tag($0) } }
                }
                ForEach(TravelBook.groups.filter { showsAll || $0.name.isEmpty }, id: \.name) { g in
                    let rows = g.range.filter { $0 < language.phrases.count && language.phrases[$0] != nil }
                    if !g.name.isEmpty, !rows.isEmpty { Text(g.name).font(.subheadline.bold()).foregroundStyle(Color.act).listRowSeparator(.hidden, edges: .bottom) }
                    ForEach(rows, id: \.self) { i in
                        HStack(alignment: .firstTextBaseline, spacing: 14) {
                            Text(TravelBook.says[i]).font(.subheadline).foregroundStyle(.secondary)
                            Spacer(minLength: 0)
                            VStack(alignment: .trailing, spacing: 2) {
                                Text(language.phrases[i]!.text).font(.body.weight(.medium))
                                if !language.phrases[i]!.sound.isEmpty { Text(language.phrases[i]!.sound).font(.subheadline).foregroundStyle(.secondary) }
                            }
                            .multilineTextAlignment(.trailing).textSelection(.enabled)
                        }
                    }
                }
                let more = language.phrases.dropFirst(4).filter { $0 != nil }.count
                if more > 0 { Button(showsAll ? "Show less" : "More, \(more.of("phrase", "phrases"))") { withAnimation { showsAll.toggle() } } }
            } header: { HStack { Text("Say it"); Spacer(); if all.count == 1 { Text(language.name) } } }
        }
    }
}

/// A country's badge wherever a flag would be: its level, a dashed rim for a plan, or a plain one
struct CountryBadge: View {
    @Environment(Store.self) private var store
    let id: String
    var size: CGFloat = 40

    var body: some View {
        Group {
            if CountryMedal.exists(id) {
                if let level = store.record.level(id) { CountryMedal(id: id, level: level, isSmall: true) } else { PlanMedal(id: id, isWanted: store.record.status(id) == .want) }
            } else if !id.isEmpty { Text(Country.flag(id)).font(.system(size: size * 0.75)).fixedSize() }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}
