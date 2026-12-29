import SwiftUI

struct CountryDetail: View {
    @Environment(Store.self) private var store
    let id: String
    @State private var asking: Status??
    @State private var note = ""
    @State private var addsCity = false

    var body: some View {
        let r = store.record, c = store.atlas.countryByID[id]!, visit = r.visit(id), cities = r.cities(in: id)
        let heritage = store.atlas.setByID["unesco"]!.places.filter { r.countries(of: store.atlas.siteByID[$0]!).contains(id) }
        List {
            Section {
                HStack(spacing: 16) {
                    CountryBadge(id: id, size: 66)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(c.name).font(.title2.bold())
                        if !c.localName.isEmpty, c.localName != c.name { Text(c.localName).foregroundStyle(.secondary) }
                        Text([store.borders.continent(c), c.capital.isEmpty ? "" : "capital \(c.capital)"].filter { !$0.isEmpty }.joined(separator: ", ")).font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .listRowBackground(Color.clear).listRowInsets(EdgeInsets(top: 0, leading: 4, bottom: 12, trailing: 4)).listRowSeparator(.hidden)
                Picker("Status", selection: Binding(get: { visit?.status }, set: { s in if store.loss(id, to: s) == nil { store.setStatus(id, s) } else { asking = .some(s) } })) {
                    Text("Been").tag(Status?.some(.been)); Text("Want to go").tag(Status?.some(.want)); Text("Not yet").tag(Status?.none)
                }
                .pickerStyle(.segmented).labelsHidden()
                .listRowBackground(Color.clear).listRowInsets(EdgeInsets())
                .sensoryFeedback(.selection, trigger: visit?.status)
            }
            if let level = r.level(id) { Section("Visits") { VisitsRow(id: id, level: level) } }
            if let visit {
                Section(visit.status == .been ? "Years" : "Planned for") { YearPicker(years: visit.years, past: visit.status == .been) { store.toggleYear(id, $0) } }
            }
            Section("Cities") {
                ForEach(cities) { t in Text(t.fullName).swipeActions { Button("Remove", role: .destructive) { store.toggleCity(t) } } }
                Button("Add a city", systemImage: "plus") { addsCity = true }
            }
            if !heritage.isEmpty || id == "AQ" {
                Section {
                    NavigationLink { SetScreen(set: store.atlas.setByID[id == "AQ" ? "south" : "unesco"]!, country: id == "AQ" ? nil : id) } label: {
                        let done = heritage.filter { r.siteStatus($0) == .been }.count
                        LabeledContent(id == "AQ" ? "Antarctica steps" : "UNESCO World Heritage", value: id == "AQ" ? "\(r.progress(store.atlas.setByID["south"]!).done) of 5" : "\(done) of \(heritage.count)")
                    }
                }
            }
            if visit != nil {
                Section("Note") {
                    TextField("Anything you want to remember", text: $note, axis: .vertical).lineLimit(3...10)
                }
            }
            TravelSections(country: c)
        }
        .contentMargins(.top, 8, for: .scrollContent)
        .navigationTitle(c.name).navigationBarTitleDisplayMode(.inline)
        .navigationDestination(for: Site.self) { SiteDetail(site: $0) }
        .askBeforeLosing(id, $asking)
        .onAppear { note = visit?.note ?? "" }
        .onDisappear { store.setNote(id, note) }
        .sheet(isPresented: $addsCity) { CityPicker(country: id) }
    }
}

/// The country's badge and the number of visits behind it
private struct VisitsRow: View {
    @Environment(Store.self) private var store
    let id: String
    let level: Int

    var body: some View {
        let r = store.record, n = r.visits(id), know = store.atlas.rules.know, isHome = level == Record.homeLevel
        HStack(spacing: 18) {
            if CountryMedal.exists(id) { CountryMedal(id: id, level: level).frame(width: 112) }
            VStack(alignment: .leading, spacing: 4) {
                Text(Record.levelName(level)).font(.title3.bold())
                Text(isHome ? "Your home country" : level + 1 < know.count ? "\((know[level + 1].visits - n).of("more visit", "more visits")) to \(know[level + 1].name)" : "The highest level")
                    .font(.subheadline).foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .combine)
        if !isHome {
            Stepper(value: Binding(get: { n }, set: { store.setVisits(id, $0) }), in: r.fewestVisits(id)...999) { Text(n.of("visit", "visits")).monospacedDigit() }
                .sensoryFeedback(.selection, trigger: n)
        }
    }
}

struct CityPicker: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let country: String
    @State private var search = ""

    var body: some View {
        let q = search.plain, mine = Set(store.travels.cities)
        let all = store.atlas.cities.filter { store.borders.visible($0.country) == country && (q.isEmpty || $0.search.contains(q)) }
        NavigationStack {
            List(all) { CityRow(city: $0, isMine: mine.contains($0.id)) }
                .overlay { if all.isEmpty { ContentUnavailableView(q.isEmpty ? "No cities listed" : "No results", systemImage: "building.2") } }
                .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search cities")
                .navigationTitle("Cities in \(store.name(country))").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}

struct SiteDetail: View {
    @Environment(Store.self) private var store
    @AppStorage("placePhotos") private var photos = false
    let site: Site

    var body: some View {
        let r = store.record, status = r.siteStatus(site.id), info = store.atlas.summary(site.id), homes = r.countries(of: site)
        List {
            if photos, let p = info?.photo, p.count > 3, let url = URL(string: "https://upload.wikimedia.org/wikipedia/" + p[0]) {
                Section {
                    AsyncImage(url: url) { image in image.resizable().scaledToFill() } placeholder: { Rectangle().fill(.quaternary).overlay { ProgressView() } }
                        .frame(height: 220).frame(maxWidth: .infinity).clipped().listRowInsets(EdgeInsets())
                        .accessibilityLabel("Photo of \(site.name)")
                } footer: { Text("Photo: \(p[2]), \(p[3]), via Wikimedia Commons") }
            }
            Section {
                HStack(alignment: .top, spacing: 16) {
                    SiteIcon(site: site, size: 54)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(site.name).font(.title2.bold())
                        Text([store.atlas.kindText(site), r.place(of: site)].filter { !$0.isEmpty }.joined(separator: ", ")).foregroundStyle(.secondary)
                        if !site.unescoName.isEmpty { Text("UNESCO name: \(site.unescoName)").font(.footnote).foregroundStyle(.secondary) }
                    }
                }
                .listRowBackground(Color.clear).listRowInsets(EdgeInsets(top: 0, leading: 4, bottom: 12, trailing: 4)).listRowSeparator(.hidden)
                Picker("Status", selection: Binding(get: { status }, set: { store.setSite(site, $0) })) {
                    Text("Been").tag(Status?.some(.been)); Text("Want to go").tag(Status?.some(.want)); Text("Not yet").tag(Status?.none)
                }
                .pickerStyle(.segmented).labelsHidden().listRowBackground(Color.clear).listRowInsets(EdgeInsets())
            }
            if let status {
                Section(status == .been ? "Years" : "Planned for") { YearPicker(years: store.travels.log[site.id]?.years ?? [], past: status == .been) { store.toggleYear(site, $0) } }
                if homes.count > 1, status == .been {
                    Section {
                        Picker("Where you saw it", selection: Binding(get: { store.travels.log[site.id]?.country }, set: { store.setCountry(site, $0) })) {
                            Text("Not set").tag(String?.none)
                            ForEach(homes, id: \.self) { Text(store.name($0)).tag(String?.some($0)) }
                        }
                    }
                }
            }
            if let info, !info.text.isEmpty {
                Section {
                    Text(info.text)
                    if let a = info.article, let url = URL(string: "https://en.wikipedia.org/wiki/" + (a.replacingOccurrences(of: " ", with: "_").addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? "")) { Link("Read more on Wikipedia", destination: url) }
                } footer: { Text("Shortened from Wikipedia, CC BY-SA 4.0") }
            }
            if site.isUNESCO {
                Section("Why it's on the UNESCO list") {
                    ForEach(site.criteria.map { String($0) }, id: \.self) { k in LabeledContent { Text("(\(store.atlas.rules.roman[k] ?? ""))").foregroundStyle(.secondary) } label: { Text(store.atlas.rules.reasons[k] ?? "") } }
                    if site.listed > 0 { LabeledContent("Listed", value: String(site.listed)) }
                }
            }
        }
        .contentMargins(.top, 8, for: .scrollContent)
        .navigationTitle(site.name).navigationBarTitleDisplayMode(.inline)
    }
}
