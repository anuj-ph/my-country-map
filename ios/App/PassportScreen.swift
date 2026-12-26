import SwiftUI

struct PassportScreen: View {
    @Environment(Store.self) private var store
    @State private var search = ""
    @State private var page = 0

    var body: some View {
        let r = store.record, all = r.allBeen.sorted { (r.firstYear($0.id), $0.name) < (r.firstYear($1.id), $1.name) }, q = search.plain
        let pages = stride(from: 0, to: all.count, by: 6).map { Array(all[$0..<min($0 + 6, all.count)]) }
        NavigationStack {
            Group {
                if !q.isEmpty {
                    List(store.borders.shown.filter { $0.search.contains(q) }) { c in
                        NavigationLink(value: c) { HStack { Stamp(country: c).frame(width: 96).opacity(r.status(c.id) == .been ? 1 : 0.25); Text(c.name); Spacer(); CountryButtons(id: c.id) } }
                    }
                } else if all.isEmpty {
                    ContentUnavailableView("No stamps yet", systemImage: "book.closed", description: Text("You get a stamp for every country you've been to."))
                } else {
                    VStack(spacing: 8) {
                        TabView(selection: $page) {
                            ForEach(pages.indices, id: \.self) { i in PassportPage(number: i + 1, countries: pages[i]).tag(i).padding(.horizontal, 22).padding(.vertical, 8) }
                        }
                        .tabViewStyle(.page(indexDisplayMode: .never))
                        Text("Page \(min(page + 1, pages.count)) of \(pages.count)").font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
                        Text("Souvenir stamps, drawn in the style of real ones.").font(.caption).foregroundStyle(.secondary).padding(.bottom, 10)
                    }
                    .sensoryFeedback(.selection, trigger: page)
                }
            }
            .background(Color.page)
            .navigationTitle("My passport")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Text(all.count.of("stamp", "stamps")).font(.subheadline).foregroundStyle(.secondary) } }
            .searchable(text: $search, prompt: "Find or add a stamp")
            .navigationDestination(for: Country.self) { CountryDetail(id: $0.id) }
        }
    }
}

private struct PassportPage: View {
    let number: Int
    let countries: [Country]

    var body: some View {
        let columns = [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)]
        VStack(spacing: 0) {
            HStack { Text("VISAS"); Spacer(); Text(verbatim: "\(number)") }.font(.caption.weight(.semibold)).kerning(2).foregroundStyle(.black.opacity(0.5))
            Spacer(minLength: 8)
            LazyVGrid(columns: columns, spacing: 34) {
                ForEach(countries) { c in NavigationLink(value: c) { Stamp(country: c) }.buttonStyle(.plain) }
            }
            Spacer(minLength: 8)
            if countries.count < 5 { Spacer() }
        }
        .padding(18)
        .frame(maxWidth: 480, maxHeight: 640)
        .background { PaperPattern().background(Color(hex: "#f7f1e1")) }
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .shadow(color: .black.opacity(0.18), radius: 14, y: 6)
    }
}

/// Faint wavy lines, like the background print of a passport page
private struct PaperPattern: View {
    var body: some View {
        Canvas { g, size in
            for i in stride(from: -40.0, to: size.height + 40, by: 9) {
                var p = Path()
                p.move(to: CGPoint(x: 0, y: i))
                for x in stride(from: 0.0, through: size.width, by: 6) { p.addLine(to: CGPoint(x: x, y: i + 9 * sin(x / 34 + i / 60) + 4 * cos(x / 13))) }
                g.stroke(p, with: .color(Color(hex: Int(i) % 2 == 0 ? "#b5651d" : "#1d6f6f").opacity(0.13)), lineWidth: 0.7)
            }
        }
    }
}
