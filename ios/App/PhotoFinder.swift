import SwiftUI
import Photos

/// Works out which countries someone has been to from where their photos were taken. Runs on the phone.
struct PhotoFinder: View {
    struct Found: Identifiable { let id: String; var years: [Int]; var photos: Int; var isOn = true }
    enum Stage { case start, looking(Double), done, denied }

    @Environment(Store.self) private var store
    @Environment(\.openURL) private var openURL
    @Environment(\.dismiss) private var dismiss
    var onDone: (() -> Void)?
    @State private var stage = Stage.start
    @State private var found: [Found] = []
    @State private var isLimited = false

    var body: some View {
        Group {
            switch stage {
            case .start:
                ContentUnavailableView {
                    Label("Find countries in your photos", systemImage: "photo.on.rectangle.angled")
                } description: {
                    Text("Many photos remember where they were taken. The app reads those places on your iPhone and suggests countries. No photo or location leaves it.")
                } actions: { Button("Look through my photos") { Task { await look() } }.buttonStyle(.borderedProminent).controlSize(.large) }
            case .looking(let p):
                VStack(spacing: 16) { ProgressView(value: p).tint(.been); Text("Looking through your photos").foregroundStyle(.secondary) }.padding(40)
            case .denied:
                ContentUnavailableView {
                    Label("No access to photos", systemImage: "lock")
                } description: { Text("Allow access in Settings to find countries this way. You can also add them by hand.") } actions: { Button("Open Settings") { if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) } } }
            case .done: results
            }
        }
        .navigationTitle("Photos").navigationBarTitleDisplayMode(.inline)
        .task { if Launch.looksAtPhotos { await look() } }
    }

    @ViewBuilder private var results: some View {
        let picked = found.filter(\.isOn)
        if found.isEmpty {
            ContentUnavailableView("No new countries found", systemImage: "photo", description: Text(isLimited ? "You shared only some photos. Allow all of them in Settings to find more." : "Your photos have no places in them, or you've already added those countries and years."))
        } else {
            List {
                Section {
                    ForEach($found) { $f in
                        Toggle(isOn: $f.isOn) {
                            HStack(spacing: 14) {
                                Text(Country.flag(f.id)).font(.largeTitle)
                                VStack(alignment: .leading, spacing: 2) { Text(store.name(f.id)); Text("\(f.years.map(String.init).joined(separator: ", ")), \(f.photos.of("photo", "photos"))").font(.subheadline).foregroundStyle(.secondary) }
                            }
                        }
                    }
                } header: { Text("Found in your photos") } footer: { Text("Saved pictures from other people can add places you haven't been to, so check the list first.") }
            }
            .safeAreaInset(edge: .bottom) {
                Button { store.add(picked.map { ($0.id, $0.years) }); if let onDone { onDone() } else { dismiss() } } label: { Text("Add \(picked.count.of("country", "countries"))").frame(maxWidth: .infinity) }
                    .buttonStyle(.borderedProminent).controlSize(.large).disabled(picked.isEmpty).padding().background(.bar)
            }
        }
    }

    private func look() async {
        let access = await PHPhotoLibrary.requestAuthorization(for: .readWrite)
        guard access == .authorized || access == .limited else { return stage = .denied }
        isLimited = access == .limited
        stage = .looking(0)
        let raw = await Task.detached(priority: .userInitiated) { PhotoFinder.scan { p in Task { @MainActor in if case .looking = stage { stage = .looking(p) } } } }.value
        var all: [String: Found] = [:]
        for (id, hits) in raw {
            let home = store.borders.visible(id)
            var f = all[home] ?? Found(id: home, years: [], photos: 0)
            f.years = Array(Set(f.years + hits.keys)).sorted()
            f.photos += hits.values.reduce(0, +)
            all[home] = f
        }
        found = all.values.filter { f in store.atlas.countryByID[f.id] != nil && (store.record.status(f.id) != .been || !Set(f.years).isSubset(of: store.record.visit(f.id)?.years ?? [])) }
            .sorted { $0.photos > $1.photos }
        stage = .done
    }

    /// Photos in each entry, by year. Nearby photos share one lookup.
    private nonisolated static func scan(_ progress: @escaping (Double) -> Void) -> [String: [Int: Int]] {
        let assets = PHAsset.fetchAssets(with: nil), world = WorldShapes.shared, calendar = Calendar.current
        var near: [SIMD2<Int32>: String] = [:], hits: [String: [Int: Int]] = [:]
        assets.enumerateObjects { a, i, _ in
            if i % 500 == 0 { progress(Double(i) / Double(max(1, assets.count))) }
            guard let c = a.location?.coordinate, let date = a.creationDate, abs(c.latitude) + abs(c.longitude) > 0.001 else { return }
            let cell = SIMD2<Int32>(Int32((c.longitude * 50).rounded()), Int32((c.latitude * 50).rounded()))
            let id: String
            if let known = near[cell] { id = known } else { id = world.shape(lon: c.longitude, lat: c.latitude) ?? ""; near[cell] = id }
            if !id.isEmpty { hits[id, default: [:]][calendar.component(.year, from: date), default: 0] += 1 }
        }
        return hits
    }
}
