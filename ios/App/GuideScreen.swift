import SwiftUI

/// The guide: an index with a search box and one short page for each thing
struct GuidePage: Identifiable, Hashable { let id, title, group: String; let blocks: [Block]
    enum Block: Hashable { case text(String), bullet(String), step(Int, String) }
    var words: String { ([title] + blocks.map { switch $0 { case .text(let t), .bullet(let t), .step(_, let t): t } }).joined(separator: " ").plain }

    /// Written for this app in guide.txt: "# group", "## page", "- bullet", "1. step"
    static let all: [GuidePage] = {
        guard let url = Bundle.main.url(forResource: "guide", withExtension: "txt"), let text = try? String(contentsOf: url, encoding: .utf8) else { return [] }
        var out: [GuidePage] = [], group = "", title = "", blocks: [Block] = [], step = 0
        func close() { if !title.isEmpty { out.append(GuidePage(id: "\(out.count)", title: title, group: group, blocks: blocks)) }; title = ""; blocks = []; step = 0 }
        for raw in text.split(separator: "\n") {
            let l = String(raw)
            if l.hasPrefix("## ") { close(); title = String(l.dropFirst(3)) }
            else if l.hasPrefix("# ") { close(); group = String(l.dropFirst(2)) }
            else if l.hasPrefix("- ") { blocks.append(.bullet(String(l.dropFirst(2)))) }
            else if l.hasPrefix("1. ") { step += 1; blocks.append(.step(step, String(l.dropFirst(3)))) }
            else { step = 0; blocks.append(.text(l)) }
        }
        close()
        return out
    }()
}

struct GuideScreen: View {
    @State private var words = ""

    var body: some View {
        let q = words.plain.split(separator: " "), found = GuidePage.all.filter { p in q.allSatisfy { p.words.contains($0) } }
        List {
            ForEach(found.map(\.group).reduce(into: [String]()) { if $0.last != $1 { $0.append($1) } }, id: \.self) { g in
                Section(g) { ForEach(found.filter { $0.group == g }) { p in NavigationLink { GuideReader(at: Int(p.id) ?? 0) } label: { Text(p.title) } } }
            }
            if found.isEmpty { ContentUnavailableView.search(text: words) }
        }
        .searchable(text: $words, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search the guide")
        .navigationTitle("How to use the app").navigationBarTitleDisplayMode(.inline)
    }
}

private struct GuideReader: View {
    @State var at: Int

    var body: some View {
        let all = GuidePage.all, p = all[min(at, all.count - 1)]
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("\(p.group), page \(at + 1) of \(all.count)").font(.subheadline).foregroundStyle(.secondary)
                Text(p.title).font(.title.bold())
                ForEach(Array(p.blocks.enumerated()), id: \.offset) { _, b in
                    switch b {
                    case .text(let t): Text(LocalizedStringKey(t))
                    case .bullet(let t): HStack(alignment: .firstTextBaseline, spacing: 10) { Text(verbatim: "•").bold(); Text(LocalizedStringKey(t)) }
                    case .step(let n, let t): HStack(alignment: .firstTextBaseline, spacing: 12) { Text(verbatim: "\(n)").font(.subheadline.bold()).foregroundStyle(.white).frame(width: 26, height: 26).background(Color.act, in: Circle()); Text(LocalizedStringKey(t)) }
                    }
                }
                HStack {
                    if at > 0 { Button("Previous", systemImage: "chevron.left") { at -= 1 } }
                    Spacer()
                    if at + 1 < all.count { Button { at += 1 } label: { HStack { Text("Next"); Image(systemName: "chevron.right") } } }
                }
                .buttonStyle(.bordered).padding(.top, 12)
            }
            .padding(20).frame(maxWidth: 640, alignment: .leading).frame(maxWidth: .infinity)
        }
        .id(at)
        .navigationBarTitleDisplayMode(.inline)
    }
}
