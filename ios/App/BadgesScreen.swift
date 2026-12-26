import SwiftUI

struct BadgesScreen: View {
    @Environment(Store.self) private var store
    @State private var path = NavigationPath()

    var body: some View {
        let all = store.badges, me = all.first { $0.id == "Countries" }!
        let next = all.filter { $0.next != nil && $0.count > 0 }.sorted { $0.fraction > $1.fraction }.prefix(2)
        NavigationStack(path: $path) {
            List {
                Section {
                    NavigationLink(value: me) {
                        HStack(spacing: 18) {
                            Medal(badge: me).frame(width: 84)
                            VStack(alignment: .leading, spacing: 5) {
                                Text("Your level").font(.subheadline).foregroundStyle(.secondary)
                                Text(me.current?.name ?? "Not started").font(.title2.bold())
                                ProgressLine(value: me.fraction)
                                Text(me.next.map { "\(($0.need - me.count).of("more country", "more countries")) to \($0.name)" } ?? "Every country").font(.footnote).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
                if !next.isEmpty {
                    Section("Up next") {
                        ForEach(Array(next)) { b in
                            NavigationLink(value: b) {
                                HStack(spacing: 14) {
                                    Medal(badge: b, level: b.next, isLocked: true).frame(width: 46)
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text("\(b.id), \(b.next.map(b.lowered) ?? "")").font(.headline)
                                        Text(b.summary).font(.subheadline).foregroundStyle(.secondary)
                                        ProgressLine(value: b.fraction)
                                    }
                                }
                            }
                        }
                    }
                }
                ForEach(Record.badgeGroups, id: \.self) { name in
                    let some = all.filter { $0.group == name }
                    Section {
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8, alignment: .top), count: 3), spacing: 18) {
                            ForEach(some) { b in
                                Button { path.append(b) } label: {
                                    VStack(spacing: 6) {
                                        Medal(badge: b).frame(width: 78).opacity(b.current == nil ? 0.55 : 1)
                                        Text(b.id).font(.footnote.weight(.medium)).multilineTextAlignment(.center).foregroundStyle(b.current == nil ? Color.secondary : Color.primary)
                                    }
                                    .frame(maxWidth: .infinity)
                                }
                                .buttonStyle(.borderless)
                                .accessibilityLabel("\(b.id), \(b.current?.name ?? "not earned yet"), \(b.summary)")
                            }
                        }
                        .padding(.vertical, 10)
                    } header: { HStack { Text(name); Spacer(); Text("\(some.filter { $0.current != nil }.count) of \(some.count)") } }
                }
            }
            .navigationTitle("Badges")
            .navigationDestination(for: Badge.self) { BadgeDetail(name: $0.id) }
            .navigationDestination(for: PlaceSet.self) { SetScreen(set: $0) }
            .navigationDestination(for: Site.self) { SiteDetail(site: $0) }
        }
    }
}

private struct BadgeDetail: View {
    @Environment(Store.self) private var store
    let name: String

    var body: some View {
        let b = store.badges.first { $0.id == name }!, set = store.atlas.sets.first { $0.name == name || (name == "Heritage trail" && $0.id == "unesco") }
        List {
            VStack(spacing: 8) {
                Medal(badge: b).frame(width: 150)
                Text(b.current?.name ?? "Not earned yet").font(.title.bold())
                Text(b.next.map { "\(($0.need - b.count).formatted()) more for \(b.lowered($0))" } ?? "Every level earned").foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity).listRowBackground(Color.clear)
            if let set, !set.steps.isEmpty { Section("Steps") { ForEach(set.steps, id: \.self) { StepRow(step: $0) } } }
            Section("Levels") {
                ForEach(b.levels.reversed(), id: \.self) { l in
                    let got = b.count >= l.need
                    HStack(spacing: 14) {
                        Medal(badge: b, level: l, isLocked: !got).frame(width: 48)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(l.name).font(.headline).foregroundStyle(got ? .primary : .secondary)
                            Text(b.needText(l)).font(.subheadline).foregroundStyle(.secondary)
                            if l == b.next { ProgressLine(value: b.fraction) }
                        }
                        Spacer()
                        Text(got ? b.earned(l).map { "Earned \(String($0))" } ?? "Earned" : "\((l.need - b.count).formatted()) to go").font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            if name == "A to Z" {
                Section("Alphabet") {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 6), spacing: 8) {
                        ForEach(store.record.letters) { l in
                            Text(l.id).font(.headline).frame(maxWidth: .infinity, minHeight: 44)
                                .background(l.status == .been ? Color.been : l.status == .want ? Color.want : Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 12))
                                .foregroundStyle(l.status == nil ? AnyShapeStyle(l.countries.isEmpty ? .quaternary : .primary) : AnyShapeStyle(.black))
                                .accessibilityLabel("\(l.id), \(l.countries.isEmpty ? "no countries" : l.status == .been ? "been" : "\(l.countries.count) to choose from")")
                        }
                    }
                    .padding(.vertical, 6)
                }
            }
            if let set, set.steps.isEmpty { Section { NavigationLink(value: set) { Text(name == "Heritage trail" ? "See the UNESCO sites" : "See the places") } } }
        }
        .navigationTitle(name).navigationBarTitleDisplayMode(.inline)
    }
}
