import SwiftUI

struct PlacesScreen: View {
    enum Kind: String, CaseIterable, Identifiable { case countries = "Countries", cities = "Cities", collections = "Collections"; var id: Self { self } }
    enum Filter: String, CaseIterable, Identifiable { case all = "All", been = "Been", want = "Want to go", not = "Not yet"; var id: Self { self } }

    @Environment(Store.self) private var store
    @State private var kind = Launch.kind
    @State private var filter = Filter.all
    @State private var search = ""
    @AppStorage("sortAZ") private var sortAZ = false

    var body: some View {
        NavigationStack {
            Group {
                switch kind {
                case .countries: countries
                case .cities: cities
                case .collections: collections
                }
            }
            .navigationTitle("Places")
            .searchable(text: $search, prompt: kind == .cities ? "Search 7,000 cities" : kind == .countries ? "Search countries" : "Search every place")
            .toolbar {
                if kind != .collections {
                    ToolbarItem(placement: .topBarTrailing) {
                        Menu {
                            Picker("Show", selection: $filter) { ForEach(Filter.allCases) { Text($0.rawValue).tag($0) } }
                            if kind == .countries { Picker("Sort", selection: $sortAZ) { Text("By continent").tag(false); Text("All A to Z").tag(true) } }
                        } label: { Label("Filter and sort", systemImage: filter == .all ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill") }
                    }
                }
            }
            .navigationDestination(for: Country.self) { CountryDetail(id: $0.id) }
            .navigationDestination(for: PlaceSet.self) { SetScreen(set: $0) }
            .navigationDestination(for: Site.self) { SiteDetail(site: $0) }
        }
    }

    private var kindPicker: some View {
        Section {
            Picker("Kind", selection: $kind) { ForEach(Kind.allCases) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented).labelsHidden()
        }
        .listRowBackground(Color.clear).listRowInsets(EdgeInsets()).listRowSeparator(.hidden)
    }

    private func passes(_ s: Status?) -> Bool {
        switch filter {
        case .all: true
        case .been: s == .been
        case .want: s == .want
        case .not: s == nil
        }
    }

    private var countries: some View {
        let q = search.trimmingCharacters(in: .whitespaces).plain
        let list = store.borders.shown.filter { (q.isEmpty || $0.search.contains(q) || $0.localName.plain.contains(q)) && passes(store.record.status($0.id)) }
        return List {
            kindPicker
            if list.isEmpty { ContentUnavailableView("No countries here", systemImage: "globe", description: Text(q.isEmpty ? "Try another filter." : "Check the spelling, or clear the filter.")).listRowBackground(Color.clear) }
            if sortAZ || !q.isEmpty { Section { ForEach(list) { CountryRow(country: $0) } } } else {
                ForEach(store.atlas.rules.continents, id: \.self) { k in
                    let some = list.filter { store.borders.continent($0) == k }
                    if !some.isEmpty {
                        Section { ForEach(some) { CountryRow(country: $0) } } header: {
                            HStack { Text(k); Spacer(); Text("\(some.filter { store.record.status($0.id) == .been }.count) been").monospacedDigit() }
                        }
                    }
                }
            }
        }
    }

    private var cities: some View {
        let q = search.trimmingCharacters(in: .whitespaces).plain, mine = Set(store.travels.cities)
        let list = store.atlas.cities.lazy.filter { c in (q.isEmpty || c.search.contains(q)) && (filter == .all || filter == .want || (filter == .been) == mine.contains(c.id)) }
        let shown = Array((q.isEmpty && filter == .all ? AnySequence(store.travels.cities.compactMap { store.atlas.cityByID[$0] } + store.atlas.cities.lazy.filter { !mine.contains($0.id) }.prefix(150)) : AnySequence(list.prefix(200))))
        return List {
            kindPicker
            if shown.isEmpty { ContentUnavailableView.search(text: search).listRowBackground(Color.clear) }
            Section { ForEach(shown) { CityRow(city: $0, isMine: mine.contains($0.id)) } } footer: { if !shown.isEmpty, q.isEmpty { Text("Search to find any other city.") } }
        }
    }

    @ViewBuilder private var collections: some View {
        let q = search.trimmingCharacters(in: .whitespaces).plain
        if q.isEmpty {
            List {
                kindPicker
                Section { ForEach(store.atlas.sets.filter { !$0.isHidden }) { s in NavigationLink(value: s) { SetRow(set: s) } } }
            }
        } else {
            let found = store.atlas.sites.filter { $0.search.contains(q) || store.record.place(of: $0).plain.contains(q) }.sorted { $0.fame > $1.fame }.prefix(150)
            List {
                kindPicker
                if found.isEmpty { ContentUnavailableView.search(text: search).listRowBackground(Color.clear) }
                Section { ForEach(Array(found)) { SiteRow(site: $0) } }
            }
        }
    }
}

struct CountryRow: View {
    @Environment(Store.self) private var store
    let country: Country

    var body: some View {
        let years = store.record.visit(country.id)?.years ?? []
        NavigationLink(value: country) {
            HStack(spacing: 14) {
                Group {
                    if let level = store.record.level(country.id), CountryMedal.exists(country.id) { CountryMedal(id: country.id, level: level, isSmall: true) }
                    else { Text(country.flag).font(.largeTitle).fixedSize().accessibilityHidden(true) }
                }
                .frame(width: 44, height: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(country.name)
                    if !years.isEmpty { Text(years.map(String.init).joined(separator: ", ")).font(.subheadline).foregroundStyle(.secondary) }
                }
                Spacer(minLength: 4)
                CountryButtons(id: country.id)
            }
        }
    }
}

struct CityRow: View {
    @Environment(Store.self) private var store
    let city: City
    let isMine: Bool

    var body: some View {
        Button { store.toggleCity(city) } label: {
            HStack(spacing: 14) {
                Text(Country.flag(store.borders.visible(city.country))).font(.title).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(city.fullName).foregroundStyle(Color.primary)
                    Text(store.name(store.borders.visible(city.country))).font(.subheadline).foregroundStyle(Color.secondary)
                }
                Spacer()
                Image(systemName: isMine ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(isMine ? AnyShapeStyle(Color.been) : AnyShapeStyle(.tertiary))
            }
        }
        .accessibilityAddTraits(isMine ? .isSelected : [])
        .sensoryFeedback(.selection, trigger: isMine)
    }
}

struct SetRow: View {
    @Environment(Store.self) private var store
    let set: PlaceSet

    var body: some View {
        let p = store.record.progress(set)
        HStack(spacing: 14) {
            LineIcon(path: store.atlas.rules.art[set.name] ?? "").frame(width: 34, height: 34).foregroundStyle(Color.act)
            VStack(alignment: .leading, spacing: 5) {
                Text(set.name).font(.headline)
                Text(set.detail).font(.subheadline).foregroundStyle(.secondary)
                ProgressLine(value: Double(p.done) / Double(max(1, p.of)))
            }
            Text("\(p.done)/\(p.of.formatted())").font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
        }
        .padding(.vertical, 4)
    }
}

struct SiteRow: View {
    @Environment(Store.self) private var store
    let site: Site

    var body: some View {
        let gone = store.atlas.rules.gone.contains(site.id), years = store.travels.log[site.id]?.years ?? []
        NavigationLink(value: site) {
            HStack(spacing: 14) {
                SiteIcon(site: site)
                VStack(alignment: .leading, spacing: 2) {
                    Text(site.name)
                    Text(gone ? "No longer standing" : ([store.record.place(of: site)] + years.map(String.init)).joined(separator: ", ")).font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer(minLength: 4)
                if !gone { SiteButtons(site: site) }
            }
        }
        .disabled(gone)
    }
}

/// One collection, such as UNESCO World Heritage or the Antarctica steps
struct SetScreen: View {
    @Environment(Store.self) private var store
    let set: PlaceSet
    var country: String?
    @State private var search = ""
    @State private var filter = PlacesScreen.Filter.all
    @State private var kind = ""

    var body: some View {
        let p = store.record.progress(set), sites = set.places.map { store.atlas.siteByID[$0]! }.filter { s in country.map { store.record.countries(of: s).contains($0) } ?? true }
        List {
            if set.steps.isEmpty { list(sites) } else {
                Section { ForEach(set.steps, id: \.self) { StepRow(step: $0) } } header: { Text("\(p.done) of \(p.of) steps") } footer: { Text(set.source) }
            }
        }
        .navigationTitle(country.map { "\(set.name) in \(store.name($0))" } ?? set.name)
        .navigationBarTitleDisplayMode(country == nil && set.name.count < 20 ? .large : .inline)
        .modifier(SearchWhenLong(isLong: sites.count >= 10, text: $search))
        .toolbar {
            if sites.count >= 10 {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Picker("Show", selection: $filter) { ForEach(PlacesScreen.Filter.allCases) { Text($0.rawValue).tag($0) } }
                        if set.id == "unesco" { Picker("Type", selection: $kind) { Text("All types").tag(""); ForEach(store.atlas.kinds) { Text($0.name).tag($0.id) } } }
                    } label: { Label("Filter", systemImage: filter == .all && kind.isEmpty ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill") }
                }
            }
        }
    }

    private func list(_ sites: [Site]) -> some View {
        let q = search.trimmingCharacters(in: .whitespaces).plain, kindMembers = store.atlas.kindMembers[kind]
        let all = sites.filter { s in
            let status = store.record.siteStatus(s.id)
            return (kindMembers?.contains(s.id) ?? true) && (q.isEmpty || s.search.contains(q) || store.record.place(of: s).plain.contains(q))
                && (filter == .all || (filter == .been && status == .been) || (filter == .want && status == .want) || (filter == .not && status == nil))
        }.map { ($0, store.name(store.record.countries(of: $0)[0])) }
            .sorted { q.isEmpty ? ($0.1, $0.0.name) < ($1.1, $1.0.name) : $0.0.fame > $1.0.fame }.map(\.0)
        let been = sites.filter { store.record.siteStatus($0.id) == .been }.count
        return Section {
            if all.isEmpty { ContentUnavailableView("Nothing here yet", systemImage: "mappin.slash") }
            ForEach(all) { SiteRow(site: $0) }
        } header: { Text("\(been.formatted()) of \(sites.filter { !store.atlas.rules.gone.contains($0.id) }.count.formatted()) been") } footer: { Text(set.source) }
    }
}

private struct SearchWhenLong: ViewModifier {
    let isLong: Bool
    @Binding var text: String
    func body(content: Content) -> some View { if isLong { content.searchable(text: $text, prompt: "Search by name or country") } else { content } }
}

struct StepRow: View {
    @Environment(Store.self) private var store
    let step: String

    var body: some View {
        let r = store.record
        HStack(spacing: 14) {
            Group { if step == "foot" { Text(Country.flag("AQ")).font(.title) } else { SiteIcon(site: store.atlas.siteByID[step == "site" ? "u1149" : step]!) } }.frame(width: 34)
            VStack(alignment: .leading, spacing: 2) { Text(r.stepName(step)); Text(r.stepDetail(step)).font(.subheadline).foregroundStyle(.secondary) }
            Spacer(minLength: 4)
            if step == "foot" { CountryButtons(id: "AQ") }
            else if step == "site" { NavigationLink(value: store.atlas.setByID["arctic"]!) { EmptyView() }.frame(width: 20) }
            else if r.reached(step), r.siteStatus(step) != .been { Image(systemName: "checkmark.circle").font(.title2).foregroundStyle(Color.been).accessibilityLabel("Counted") }
            else { SiteButtons(site: store.atlas.siteByID[step]!) }
        }
    }
}
