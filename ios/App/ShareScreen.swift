import SwiftUI

struct ShareScreen: View {
    enum Look: String, CaseIterable, Identifiable { case light = "Light", dark = "Dark", coral = "Coral"; var id: Self { self } }
    enum Below: String, CaseIterable, Identifiable { case flags = "Flags", stamps = "Stamps", none = "Map only"; var id: Self { self } }

    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @AppStorage("shareLook") private var look = Look.light
    @AppStorage("shareBelow") private var below = Below.flags
    @State private var picture: UIImage?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    if let picture { Image(uiImage: picture).resizable().scaledToFit().clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous)).shadow(color: .black.opacity(0.18), radius: 14, y: 6).padding(.horizontal, 30).accessibilityLabel("Your map card") }
                    Picker("Colour", selection: $look) { ForEach(Look.allCases) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented)
                    Picker("Below the map", selection: $below) { ForEach(Below.allCases) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented)
                    if let picture {
                        ShareLink(item: Image(uiImage: picture), preview: SharePreview("My country map", image: Image(uiImage: picture))) { Label("Share", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity) }
                            .buttonStyle(.borderedProminent).controlSize(.large)
                    }
                }
                .padding(20)
            }
            .navigationTitle("Share my map").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .onAppear(perform: draw).onChange(of: look, draw).onChange(of: below, draw)
        }
    }

    private func draw() {
        let r = ImageRenderer(content: ShareCard(record: store.record, look: look, below: below).environment(\.colorScheme, look == .dark ? .dark : .light))
        r.scale = 3
        picture = r.uiImage
    }
}

struct ShareCard: View {
    let record: Record
    let look: ShareScreen.Look
    let below: ShareScreen.Below

    var body: some View {
        let been = record.been, of = record.counted.count, all = record.allBeen
        let back = look == .coral ? Color(hex: "#ff5436") : look == .dark ? Color(hex: "#08191d") : Color(hex: "#eef3f2"), ink = look == .light ? Color(hex: "#0c2b30") : .white
        let ends = Set(been.map { record.borders.continent($0) }).count
        VStack(alignment: .leading, spacing: 18) {
            if !record.travels.options.showsTotals { Text("Where I’ve been").font(.system(size: 40, weight: .heavy, design: .rounded)) } else { HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(verbatim: "\(been.count)").font(.system(size: 76, weight: .heavy, design: .rounded))
                Text(been.count == 1 ? "country" : "countries").font(.system(size: 26, weight: .bold, design: .rounded))
            } }
            FlatMapPicture(record: record).frame(height: 156)
            if record.travels.options.showsTotals { HStack {
                fact((Double(been.count) / Double(max(1, of))).formatted(.percent.precision(.fractionLength(0))), "of the world"); Spacer()
                fact("\(ends)", ends == 1 ? "continent" : "continents"); Spacer()
                fact("\(record.travels.cities.count)", record.travels.cities.count == 1 ? "city" : "cities")
            } }
            if below == .flags { FlowRow(spacing: 5) { ForEach(all) { Text($0.flag).font(.system(size: all.count > 60 ? 18 : 26)) } } }
            if below == .stamps {
                VStack { LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: 18) { ForEach(Array(all.prefix(12))) { Stamp(country: $0) } } }.padding(14).background(Color(hex: "#f7f1e1"), in: RoundedRectangle(cornerRadius: 16))
            }
            Text("My Country Map").font(.system(size: 13, weight: .semibold, design: .rounded)).opacity(0.7)
        }
        .foregroundStyle(ink)
        .padding(26).frame(width: 390)
        .background(back)
    }

    private func fact(_ n: String, _ text: String) -> some View { VStack(alignment: .leading, spacing: 0) { Text(n).font(.system(size: 24, weight: .heavy, design: .rounded)); Text(text).font(.system(size: 13)).opacity(0.75) } }
}
