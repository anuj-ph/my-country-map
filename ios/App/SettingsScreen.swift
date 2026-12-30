import SwiftUI
import UniformTypeIdentifiers

struct BackupFile: FileDocument {
    static let readableContentTypes = [UTType.json]
    var data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

struct SettingsScreen: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @AppStorage("placePhotos") private var photos = false
    @State private var backup: BackupFile?
    @State private var saves = false
    @State private var showsWelcome = false

    var body: some View {
        let o = store.travels.options
        NavigationStack {
            Form {
                Section {
                    NavigationLink { PhotoFinder() } label: { Label("Find countries in your photos", systemImage: "photo.on.rectangle.angled") }
                }
                Section { TotalsSwitch() } footer: { Text("Off hides your totals, goal and percentages, and keeps everything you added.") }
                Section("Countries and borders") {
                    NavigationLink { HomePicker() } label: { LabeledContent("Home country", value: o.home.isEmpty ? "Not set" : store.name(o.home)) }
                    Picker("Country count", selection: Binding(get: { store.travels.goal.countsAll }, set: { v in store.setGoal { $0.countsAll = v } })) {
                        Text("195 UN countries").tag(false); Text("All \(store.borders.shown.count) countries and territories").tag(true)
                    }
                    .pickerStyle(.navigationLink)
                    Toggle("Show the UK as four nations", isOn: Binding(get: { o.ukNations }, set: { v in store.setOptions { $0.ukNations = v } }))
                    NavigationLink("Countries on two continents") { TwoContinents() }
                    NavigationLink("Disputed territories") { Disputes() }
                }
                Section {
                    Button("Save a backup", systemImage: "square.and.arrow.up") { if let d = try? store.travels.encoded() { backup = BackupFile(data: d); saves = true } }
                    RestoreButton()
                } header: { Text("Your data") } footer: { Text("Your travels stay on this iPhone, and in its iCloud or computer backup if you use one. Backups open in the Android app too.") }
                Section {
                    Toggle("Photos of places", isOn: $photos)
                } footer: { Text("They load from Wikimedia and need internet. Wikimedia then sees your IP address and which photo you opened.") }
                Section {
                    NavigationLink("How to use the app") { GuideScreen() }
                    NavigationLink("Privacy") { PrivacyText() }
                    NavigationLink("Sources") { Sources() }
                    Button("Welcome guide") { showsWelcome = true }
                }
            }
            .navigationTitle("Settings").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .fileExporter(isPresented: $saves, document: backup, contentType: .json, defaultFilename: "country-map-backup") { if case .success = $0 { store.say("Backup saved") } }
            .sheet(isPresented: $showsWelcome) { Welcome() }
        }
    }
}

struct RestoreButton: View {
    @Environment(Store.self) private var store
    @State private var opens = false
    @State private var found: (travels: Travels, skipped: Int)?
    @State private var problem: String?
    var onDone: () -> Void = {}

    var body: some View {
        Button("Restore a backup", systemImage: "square.and.arrow.down") { opens = true }
            .fileImporter(isPresented: $opens, allowedContentTypes: [.json, .plainText]) { result in
                do {
                    let url = try result.get(), open = url.startAccessingSecurityScopedResource()
                    defer { if open { url.stopAccessingSecurityScopedResource() } }
                    found = try store.readBackup(Data(contentsOf: url))
                } catch { problem = (error as? BackupError)?.errorDescription ?? "That file could not be opened." }
            }
            .alert("Replace your travels?", isPresented: Binding(get: { found != nil }, set: { if !$0 { found = nil } })) {
                Button("Cancel", role: .cancel) {}
                Button("Replace", role: .destructive) { if let f = found { store.restore(f.travels); onDone() } }
            } message: { Text(comparison) }
            .alert("That did not work", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) { Button("OK") {} } message: { Text(problem ?? "") }
    }

    private func size(_ t: Travels) -> String { "\(t.places.values.filter { $0.status == .been }.count.of("country", "countries")), \(t.cities.count.of("city", "cities")) and \(t.seen.count.of("place", "places"))" }
    private var comparison: String {
        guard let f = found else { return "" }
        return "You have now: \(size(store.travels)).\nThe backup has: \(size(f.travels))." + (f.skipped > 0 ? "\n\(f.skipped.of("entry is", "entries are")) not in this app's lists, so \(f.skipped == 1 ? "it is" : "they are") left out." : "")
    }
}

struct TotalsSwitch: View {
    @Environment(Store.self) private var store
    var body: some View { Toggle("Count my countries", isOn: Binding(get: { store.travels.options.showsTotals }, set: { v in store.setOptions { $0.showsTotals = v } })) }
}

struct HomePicker: View {
    @Environment(Store.self) private var store
    @State private var search = ""

    var body: some View {
        let home = store.travels.options.home
        // One country only, so these are radio buttons and not ticks
        List {
            Section {
                ForEach(store.borders.shown.filter { $0.id != "AQ" && (search.isEmpty || $0.search.contains(search.plain)) }) { c in
                    Button { store.setOptions { $0.home = home == c.id ? "" : c.id } } label: {
                        HStack { CountryBadge(id: c.id, size: 34); Text(c.name).foregroundStyle(Color.primary); Spacer(); Image(systemName: c.id == home ? "circle.inset.filled" : "circle").imageScale(.large).foregroundStyle(c.id == home ? Color.act : Color.secondary) }
                    }
                    .accessibilityAddTraits(c.id == home ? .isSelected : [])
                }
            } header: { Text("Select only one: the country you live in now.").textCase(nil) }
        }
        .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search countries")
        .navigationTitle("Where do you live?").navigationBarTitleDisplayMode(.inline)
    }
}

private struct TwoContinents: View {
    @Environment(Store.self) private var store
    var body: some View {
        Form {
            Section {
                ForEach(store.atlas.rules.twoContinents.keys.sorted { store.name($0) < store.name($1) }, id: \.self) { id in
                    let both = store.atlas.rules.twoContinents[id]!
                    Picker(selection: Binding(get: { store.travels.options.continents[id] ?? both[0] }, set: { v in store.setOptions { $0.continents[id] = v } })) { ForEach(both, id: \.self) { Text($0) } } label: { Text("\(Country.flag(id)) \(store.name(id))") }
                }
            } footer: { Text("Pick where each country counts.") }
        }
        .navigationTitle("Two continents").navigationBarTitleDisplayMode(.inline)
    }
}

private struct Disputes: View {
    @Environment(Store.self) private var store
    var body: some View {
        Form {
            Section {} footer: { Text("Choose how each area appears on your map and in your totals. The app doesn't take sides: you decide what you see.") }
            ForEach(store.atlas.rules.areas, id: \.name) { group in Section(group.name) { ForEach(group.list) { AreaPicker(area: $0) } } }
            Section("Counted apart") { ForEach(store.atlas.rules.special) { AreaPicker(area: $0) } }
        }
        .navigationTitle("Disputed territories").navigationBarTitleDisplayMode(.inline)
    }
}

private struct AreaPicker: View {
    @Environment(Store.self) private var store
    let area: Area
    var body: some View {
        Picker(area.name, selection: Binding(get: { store.borders.choice(area.id) }, set: { v in store.setOptions { $0.disputes[area.id] = v } })) {
            ForEach(area.choices, id: \.self) { c in Text(c.isEmpty ? "As held today" : c == area.id ? "Its own entry" : "Part of \(store.name(c))").tag(c) }
        }
    }
}

private struct PrivacyText: View {
    var body: some View {
        List {
            Text("My Country Map has no accounts, ads or analytics, and it never sends your travels to us or to anyone else.")
            Text("What you enter stays on your iPhone until you delete it. If you back up your iPhone, the backup includes it, under Apple's privacy policy.")
            Text("If you ask the app to find countries in your photos, it reads where and when each photo was taken. This happens on your iPhone. No photo or location leaves it, and only the countries and years you choose are kept.")
            Text("Photos of places are off until you turn them on. They load from Wikimedia, which then sees your IP address and which photo was opened, under its own privacy policy.")
            Text("Backups and pictures leave the app only when you save or share them. To delete your data, delete the app.")
        }
        .navigationTitle("Privacy").navigationBarTitleDisplayMode(.inline)
    }
}

private struct Sources: View {
    @Environment(Store.self) private var store
    var body: some View {
        List {
            Section("Places") { rows(store.atlas.rules.lists) }
            Section("Map and borders") { rows(store.atlas.rules.sources + [["mledoze/countries", "Country list. ODbL.", "github.com/mledoze/countries"]]) }
            Section("Travel pages") { rows(store.atlas.rules.travelSources) }
            Section { Text("This app is not connected with UNESCO.") }
        }
        .navigationTitle("Sources").navigationBarTitleDisplayMode(.inline)
    }
    private func rows(_ all: [[String]]) -> some View {
        ForEach(all, id: \.self) { s in
            VStack(alignment: .leading, spacing: 4) { Text(s[0]).font(.headline); Text(s[1]).font(.subheadline).foregroundStyle(.secondary); if let u = URL(string: "https://" + s[2]) { Link(s[2], destination: u).font(.subheadline) } }
        }
    }
}

struct Welcome: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                VStack(spacing: 14) {
                    FlatMapPicture(record: store.record).frame(height: 150)
                    Text("Welcome to My Country Map").font(.title.bold()).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                    Text("Mark where you've been and watch your map, passport and badges fill up. Everything stays on your iPhone.").multilineTextAlignment(.center).foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity).listRowBackground(Color.clear)
                Section { NavigationLink { HomePicker() } label: { LabeledContent { Text(store.travels.options.home.isEmpty ? "Choose" : store.name(store.travels.options.home)) } label: { Label("Where do you live?", systemImage: "house") } } }
                Section { TotalsSwitch() } footer: { Text("Some travellers love it, others would rather not. You can change it any time in Settings.") }
                Section {
                    NavigationLink { PhotoFinder(onDone: { dismiss() }) } label: { Label("Find countries in my photos", systemImage: "photo.on.rectangle.angled") }
                    RestoreButton { dismiss() }
                } header: { Text("Have trips already?") } footer: { Text("Backups from the Android app work here too.") }
            }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Start") { dismiss() } } }
        }
    }
}
