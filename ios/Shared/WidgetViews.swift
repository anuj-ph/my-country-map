import SwiftUI

private struct MapPicture: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        if let image = UIImage(contentsOfFile: WidgetFacts.map(dark: scheme == .dark).path) { Image(uiImage: image).resizable().scaledToFit().accessibilityHidden(true) }
        else { Image(systemName: "globe").font(.largeTitle).foregroundStyle(Color.sea) }
    }
}

struct SmallWidget: View {
    let facts: WidgetFacts
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            MapPicture().frame(maxWidth: .infinity)
            if facts.totals != false { Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(verbatim: "\(facts.been)").font(.system(size: 34, weight: .heavy, design: .rounded)).foregroundStyle(Color.count)
                Text("of \(facts.of)").font(.footnote).foregroundStyle(.secondary)
            }
            ProgressView(value: min(1, Double(facts.been) / Double(max(1, facts.goal)))).tint(.been) }
        }
        .accessibilityElement(children: .combine)
    }
}

struct MediumWidget: View {
    let facts: WidgetFacts
    var body: some View {
        HStack(spacing: 14) {
            MapPicture().frame(maxWidth: .infinity)
            if facts.totals != false { VStack(alignment: .leading, spacing: 3) {
                Text(verbatim: "\(facts.been)").font(.system(size: 40, weight: .heavy, design: .rounded)).foregroundStyle(Color.count)
                Text("of \(facts.of) countries").font(.caption).foregroundStyle(.secondary)
                if !facts.level.isEmpty { Text(facts.level).font(.caption.bold()) }
                Spacer(minLength: 0)
                ProgressView(value: min(1, Double(facts.been) / Double(max(1, facts.goal)))).tint(.been)
                Text(facts.been >= facts.goal ? "Goal reached" : "\(facts.goal - facts.been) to go by \(String(facts.year))").font(.caption2).foregroundStyle(.secondary)
            }
            .frame(width: 116) }
        }
        .accessibilityElement(children: .combine)
    }
}
