import SwiftUI

struct BadgesScreen: View {
    @Environment(Store.self) private var store
    @State private var path = NavigationPath()
    @State private var showsAllCountries = false

    var body: some View {
        let all = store.badges.filter { store.travels.options.showsTotals || !["Countries", "Continents"].contains($0.id) }, me = all.first { $0.id == "Countries" }
        let next = all.filter { $0.next != nil && $0.count > 0 }.sorted { $0.fraction > $1.fraction }.prefix(2)
        NavigationStack(path: $path) {
            List {
                if let me { Section {
                    NavigationLink(value: me) {
                        HStack(spacing: 18) {
                            Medal(badge: me).frame(width: 108)
                            VStack(alignment: .leading, spacing: 5) {
                                Text("Your level").font(.subheadline).foregroundStyle(.secondary)
                                Text(me.current?.name ?? "Not started").font(.title2.bold())
                                ProgressLine(value: me.fraction)
                                Text(me.next.map { "\(($0.need - me.count).of("more country", "more countries")) to \($0.name)" } ?? "Every country").font(.footnote).foregroundStyle(.secondary)
                            }
                        }
                    }
                } }
                if !next.isEmpty {
                    Section("Up next") {
                        ForEach(Array(next)) { b in
                            NavigationLink(value: b) {
                                HStack(spacing: 14) {
                                    Medal(badge: b, level: b.next, isLocked: true, isSmall: true).frame(width: 46)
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
                countriesKnown
                ForEach(Record.badgeGroups, id: \.self) { name in
                    let some = all.filter { $0.group == name }
                    Section {
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8, alignment: .top), count: 3), spacing: 18) {
                            ForEach(some) { b in
                                Button { path.append(b) } label: {
                                    VStack(spacing: 6) {
                                        Medal(badge: b).frame(width: 96)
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
            .navigationDestination(for: Country.self) { CountryDetail(id: $0.id) }
        }
    }

    private var countriesKnown: some View {
        let best = store.record.bestKnown.filter { CountryMedal.exists($0.id) }
        return Section {
            if best.isEmpty {
                Text("Go to a country three times to become a Regular. Open a country to set how many times you have been.").font(.subheadline).foregroundStyle(.secondary)
            } else {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8, alignment: .top), count: 3), spacing: 18) {
                    ForEach(showsAllCountries ? best : Array(best.prefix(6))) { c in
                        let level = store.record.level(c.id) ?? 0
                        Button { path.append(c) } label: {
                            VStack(spacing: 6) {
                                CountryMedal(id: c.id, level: level).frame(width: 96)
                                Text(c.name).font(.footnote.weight(.medium)).multilineTextAlignment(.center).foregroundStyle(Color.primary)
                            }
                            .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.borderless)
                        .accessibilityLabel("\(c.name), \(Record.levelName(level))")
                    }
                }
                .padding(.vertical, 10)
                if best.count > 6, !showsAllCountries { Button("Show all \(best.count)") { showsAllCountries = true } }
            }
        } header: { HStack { Text("Countries you know best"); Spacer(); if !best.isEmpty { Text("\(best.count)") } } }
    }
}

private struct BadgeDetail: View {
    @Environment(Store.self) private var store
    let name: String

    var body: some View {
        let b = store.badges.first { $0.id == name }!, set = store.atlas.sets.first { $0.name == name || (name == "Heritage trail" && $0.id == "unesco") }
        List {
            VStack(spacing: 8) {
                Medal(badge: b).frame(width: 180)
                Text(b.current?.name ?? "Not earned yet").font(.title.bold())
                Text(b.next.map { "\(($0.need - b.count).formatted()) more for \(b.lowered($0))" } ?? "Every level earned").foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity).listRowBackground(Color.clear)
            if let set, !set.steps.isEmpty { Section("Steps") { ForEach(set.steps, id: \.self) { StepRow(step: $0) } } }
            Section("Levels") {
                ForEach(b.levels.reversed(), id: \.self) { l in
                    let got = b.count >= l.need
                    HStack(spacing: 14) {
                        Medal(badge: b, level: l, isLocked: !got, isSmall: true).frame(width: 48)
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
            if name == "A to Z" {
                let letters = store.record.letters.filter { !$0.countries.isEmpty }
                let rest = letters.map { l in (letter: l, countries: l.countries.filter { store.record.status($0.id) != .been }) }
                LetterRows(title: "Letters to go", rows: rest.filter { $0.letter.status != .been }.map { ($0.letter.id, $0.countries) })
                LetterRows(title: "More in your letters", rows: rest.filter { $0.letter.status == .been && !$0.countries.isEmpty }.map { ($0.letter.id, $0.countries) })
            }
            if let set, set.steps.isEmpty { Section { NavigationLink(value: set) { Text(name == "Heritage trail" ? "See the UNESCO sites" : "See the places") } } }
        }
        .navigationTitle(name).navigationBarTitleDisplayMode(.inline)
    }
}

/// Letters that open to show their countries still to visit
private struct LetterRows: View {
    let title: String
    let rows: [(letter: String, countries: [Country])]

    var body: some View {
        if !rows.isEmpty {
            Section(title) {
                ForEach(rows, id: \.letter) { row in
                    DisclosureGroup {
                        ForEach(row.countries) { CountryRow(country: $0) }
                    } label: {
                        HStack(spacing: 14) {
                            Text(row.letter).font(.headline).frame(width: 34, height: 34).background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 10))
                            Text(row.countries.prefix(3).map(\.name).joined(separator: ", ") + (row.countries.count > 3 ? " and \(row.countries.count - 3) more" : "")).font(.subheadline)
                        }
                    }
                }
            }
        }
    }
}
