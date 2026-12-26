import SwiftUI

/// Been and Want buttons for a list row. Asks first when a change would remove something.
struct CountryButtons: View {
    @Environment(Store.self) private var store
    let id: String
    @State private var asking: Status??

    var body: some View {
        let status = store.record.status(id)
        HStack(spacing: 14) {
            Button { pick(status == .want ? nil : .want) } label: {
                Image(systemName: status == .want ? "bookmark.fill" : "bookmark").foregroundStyle(status == .want ? AnyShapeStyle(Color.want) : AnyShapeStyle(.tertiary))
            }
            .accessibilityLabel("Want to go to \(store.name(id))")
            .accessibilityAddTraits(status == .want ? .isSelected : [])
            Button { pick(status == .been ? nil : .been) } label: {
                Image(systemName: status == .been ? "checkmark.circle.fill" : "circle").foregroundStyle(status == .been ? AnyShapeStyle(Color.been) : AnyShapeStyle(.tertiary))
            }
            .accessibilityLabel("Been to \(store.name(id))")
            .accessibilityAddTraits(status == .been ? .isSelected : [])
        }
        .font(.title2)
        .buttonStyle(.borderless)
        .sensoryFeedback(.selection, trigger: status)
        .askBeforeLosing(id, $asking)
    }

    private func pick(_ s: Status?) { if store.loss(id, to: s) == nil { store.setStatus(id, s) } else { asking = .some(s) } }
}

extension View {
    func askBeforeLosing(_ id: String, _ asking: Binding<Status??>) -> some View { modifier(AskBeforeLosing(id: id, asking: asking)) }
}

private struct AskBeforeLosing: ViewModifier {
    @Environment(Store.self) private var store
    let id: String
    @Binding var asking: Status??

    func body(content: Content) -> some View {
        let to = asking ?? nil
        content.alert(to == nil ? "Clear \(store.name(id))?" : to == .been ? "Mark \(store.name(id)) as been?" : "Move \(store.name(id)) to Want to go?",
                      isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } })) {
            Button("Cancel", role: .cancel) {}
            Button(to == nil ? "Clear" : to == .been ? "Mark as been" : "Move", role: to == .been ? nil : .destructive) { store.setStatus(id, to) }
        } message: { Text(store.loss(id, to: to) ?? "") }
    }
}

struct SiteButtons: View {
    @Environment(Store.self) private var store
    let site: Site

    var body: some View {
        let status = store.record.siteStatus(site.id)
        HStack(spacing: 14) {
            Button { store.setSite(site, status == .want ? nil : .want) } label: {
                Image(systemName: status == .want ? "bookmark.fill" : "bookmark").foregroundStyle(status == .want ? AnyShapeStyle(Color.want) : AnyShapeStyle(.tertiary))
            }
            .accessibilityLabel("Want to go to \(site.name)")
            Button { store.setSite(site, status == .been ? nil : .been) } label: {
                Image(systemName: status == .been ? "checkmark.circle.fill" : "circle").foregroundStyle(status == .been ? AnyShapeStyle(Color.been) : AnyShapeStyle(.tertiary))
            }
            .accessibilityLabel("Been to \(site.name)")
        }
        .font(.title2)
        .buttonStyle(.borderless)
        .sensoryFeedback(.selection, trigger: status)
    }
}

/// Years as chips, with a menu to add another
struct YearPicker: View {
    let years: [Int]
    var past = true
    let toggle: (Int) -> Void

    var body: some View {
        let now = Record.thisYear, all = past ? Array((1950...now).reversed()) : Array(now...(now + 15))
        FlowRow(spacing: 8) {
            ForEach(years, id: \.self) { y in
                Button { toggle(y) } label: { Label(String(y), systemImage: "xmark").labelStyle(TrailingIcon()) }
                    .buttonStyle(.bordered).buttonBorderShape(.capsule).tint(.act)
                    .accessibilityLabel("Remove \(String(y))")
            }
            Menu {
                ForEach(all.filter { !years.contains($0) }, id: \.self) { y in Button(String(y)) { toggle(y) } }
            } label: { Label("Add a year", systemImage: "plus") }
                .buttonStyle(.bordered).buttonBorderShape(.capsule)
        }
        .padding(.vertical, 4)
    }
}

struct TrailingIcon: LabelStyle {
    func makeBody(configuration: Configuration) -> some View { HStack(spacing: 6) { configuration.title; configuration.icon.imageScale(.small).opacity(0.6) } }
}

/// Lays views out in rows, starting a new one when they run out of room
struct FlowRow: Layout {
    var spacing: CGFloat = 8

    private func rows(_ width: CGFloat, _ views: Subviews) -> (places: [CGRect], height: CGFloat) {
        var x: CGFloat = 0, y: CGFloat = 0, tall: CGFloat = 0, out: [CGRect] = []
        for v in views {
            let s = v.sizeThatFits(ProposedViewSize(width: width, height: nil))
            if x > 0, x + s.width > width { x = 0; y += tall + spacing; tall = 0 }
            out.append(CGRect(origin: CGPoint(x: x, y: y), size: s))
            x += s.width + spacing
            tall = max(tall, s.height)
        }
        return (out, y + tall)
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 320
        return CGSize(width: w, height: rows(w, subviews).height)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (v, r) in zip(subviews, rows(bounds.width, subviews).places) { v.place(at: CGPoint(x: bounds.minX + r.minX, y: bounds.minY + r.minY), proposal: ProposedViewSize(r.size)) }
    }
}

/// The message at the bottom of the screen, with Undo
struct NoticeBar: View {
    @Environment(Store.self) private var store

    var body: some View {
        if let n = store.notice {
            HStack(spacing: 14) {
                Text(n.text).font(.subheadline).lineLimit(2)
                if n.undo != nil { Button("Undo") { withAnimation { store.undo(n) } }.font(.subheadline.bold()).tint(.act) }
            }
            .padding(.horizontal, 18).padding(.vertical, 12)
            .background(.regularMaterial, in: Capsule())
            .shadow(color: .black.opacity(0.15), radius: 12, y: 4)
            .padding(.horizontal, 20)
            .transition(.move(edge: .bottom).combined(with: .opacity))
            .task(id: n.id) { try? await Task.sleep(for: .seconds(n.undo == nil ? 3 : 5)); if !Task.isCancelled { withAnimation { store.clearNotice(n.id) } } }
        }
    }
}

struct ProgressLine: View {
    let value: Double
    var body: some View { ProgressView(value: max(0, min(1, value))).tint(.been).accessibilityHidden(true) }
}

struct SiteIcon: View {
    let site: Site
    var size: CGFloat = 30
    var body: some View { LineIcon(path: site.icon).frame(width: size, height: size).foregroundStyle(site.isNature ? Color.nature : .act) }
}
