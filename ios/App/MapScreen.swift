import SwiftUI

struct MapScreen: View {
    @Environment(Store.self) private var store
    @Binding var tab: AppTab
    @AppStorage("globe") private var isGlobe = true
    @State private var layer = WorldMapView.Layer.countries
    @State private var picked: Country?
    @State private var showsSettings = false
    @State private var showsShare = false
    @State private var showsTotals = false

    var body: some View {
        NavigationStack {
            WorldMapView(record: store.record, isGlobe: isGlobe, layer: layer, rise: 48) { picked = store.atlas.countryByID[$0] }
                .ignoresSafeArea()
                .overlay(alignment: .bottom) { summary }
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("Settings", systemImage: "gearshape") { showsSettings = true } }
                    ToolbarItem(placement: .principal) {
                        Picker("Show on map", selection: $layer) { ForEach(WorldMapView.Layer.allCases) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented).fixedSize()
                    }
                    ToolbarItem(placement: .topBarTrailing) { Button("Share my map", systemImage: "square.and.arrow.up") { showsShare = true } }
                }
                .toolbarBackground(.hidden, for: .navigationBar)
        }
        .sheet(item: $picked) { c in
            NavigationStack { CountryDetail(id: c.id).toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { picked = nil } } } }
                .presentationDetents([.medium, .large])
        }
        .sheet(isPresented: $showsSettings) { SettingsScreen() }
        .sheet(isPresented: $showsShare) { ShareScreen() }
        .sheet(isPresented: $showsTotals) { JourneyScreen() }
    }

    private var summary: some View {
        let r = store.record, been = r.been.count, of = r.counted.count, goal = store.travels.goal
        return VStack(alignment: .trailing, spacing: 12) {
            VStack(spacing: 10) {
                Button { tab = .places } label: { Image(systemName: "plus").frame(width: 48, height: 48) }.accessibilityLabel("Add a country, city or place")
                Button { withAnimation { isGlobe.toggle() } } label: { Image(systemName: isGlobe ? "map" : "globe").frame(width: 48, height: 48) }.accessibilityLabel(isGlobe ? "Show a flat map" : "Show a globe")
            }
            .font(.title3.weight(.semibold)).foregroundStyle(.primary)
            .background(.regularMaterial, in: Capsule())

            if store.travels.options.showsTotals { Button { showsTotals = true } label: {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(verbatim: "\(been)").font(.system(size: 40, weight: .heavy, design: .rounded)).foregroundStyle(Color.count).contentTransition(.numericText())
                        Text("of \(of) countries").foregroundStyle(Color.primary.opacity(0.7))
                        Spacer()
                        Text(Double(been) / Double(max(1, of)), format: .percent.precision(.fractionLength(0))).font(.system(.title2, design: .rounded, weight: .bold)).foregroundStyle(Color.primary)
                    }
                    ProgressLine(value: Double(been) / Double(goal.count))
                    HStack {
                        Text(been >= goal.count ? "Goal of \(goal.count) reached" : "\(goal.count - been) to go until \(goal.count)")
                        Spacer()
                        Text("\(store.travels.cities.count.of("city", "cities")), \(r.seenSites("unesco").count) UNESCO")
                    }
                    .font(.footnote).foregroundStyle(Color.primary.opacity(0.7))
                }
                .padding(18)
                .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            }
            .buttonStyle(.plain) }
        }
        .padding(.horizontal, 14).padding(.bottom, 14)
        .animation(.snappy, value: been)
    }
}
