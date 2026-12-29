import SwiftUI
import Charts

struct JourneyScreen: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var editsGoal = false

    private struct Year: Identifiable { let id: Int; let been, planned: [Country]; let total: Int }

    var body: some View {
        let r = store.record, been = r.been, of = r.counted.count, goal = store.travels.goal, years = years
        NavigationStack {
            List {
                Section {
                    HStack {
                        figure("\(been.count)", "of \(of) countries")
                        Divider()
                        figure((Double(been.count) / Double(max(1, of))).formatted(.percent.precision(.fractionLength(0))), "of the world")
                    }
                    .padding(.vertical, 6)
                }
                Section {
                    Button { editsGoal = true } label: {
                        VStack(alignment: .leading, spacing: 8) {
                            HStack { Text("\(goal.count) countries by the end of \(String(goal.year))").font(.headline).foregroundStyle(Color.primary); Spacer(); Image(systemName: "pencil").foregroundStyle(Color.secondary) }
                            ProgressLine(value: Double(been.count) / Double(goal.count))
                            Text(plan).font(.subheadline).foregroundStyle(Color.secondary)
                        }
                    }
                } header: { Text("Your goal") }
                if years.count > 1 {
                    Section("Countries over time") {
                        Chart(years.filter { $0.id <= Record.thisYear }) { y in
                            AreaMark(x: .value("Year", y.id), y: .value("Countries", y.total)).foregroundStyle(Color.been.opacity(0.18)).interpolationMethod(.monotone)
                            LineMark(x: .value("Year", y.id), y: .value("Countries", y.total)).foregroundStyle(Color.been).interpolationMethod(.monotone)
                            PointMark(x: .value("Year", y.id), y: .value("Countries", y.total)).foregroundStyle(Color.been).symbolSize(28)
                        }
                        .chartXAxis { AxisMarks(values: .automatic(desiredCount: 5)) { v in AxisGridLine(); AxisValueLabel { if let y = v.as(Int.self) { Text(String(y)) } } } }
                        .chartXScale(domain: .automatic(includesZero: false))
                        .frame(height: 170).padding(.vertical, 8)
                    }
                }
                Section {
                    if years.isEmpty { Text("Mark a country and add a year to start your timeline.").foregroundStyle(.secondary) }
                    ForEach(years.reversed()) { y in
                        HStack(alignment: .top, spacing: 14) {
                            Text(String(y.id)).font(.headline.monospacedDigit()).frame(width: 52, alignment: .leading).foregroundStyle(y.been.isEmpty ? .secondary : .primary)
                            FlowRow(spacing: 6) { ForEach(y.been + y.planned) { c in CountryBadge(id: c.id, size: 34).opacity(y.been.contains(c) ? 1 : 0.6).accessibilityLabel(c.name + (y.been.contains(c) ? "" : ", planned")) } }
                            Text(y.id < Record.thisYear && y.been.isEmpty ? "–" : "\(y.total)").font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
                        }
                    }
                } header: { Text("Year by year") } footer: { if !years.isEmpty { Text("New countries each year and the running total. Faded badges are plans.") } }
                Section("Continents") {
                    ForEach(store.atlas.rules.continents, id: \.self) { k in
                        let all = r.counted(in: k), n = all.filter { r.status($0.id) == .been }.count
                        HStack { Text(k).frame(width: 120, alignment: .leading); ProgressLine(value: Double(n) / Double(max(1, all.count))); Text("\(n)/\(all.count)").font(.subheadline.monospacedDigit()).foregroundStyle(.secondary).frame(width: 58, alignment: .trailing) }
                            .accessibilityElement(children: .combine)
                    }
                }
            }
            .navigationTitle("My totals")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .sheet(isPresented: $editsGoal) { GoalEditor() }
    }

    private func figure(_ n: String, _ text: String) -> some View {
        VStack(spacing: 2) { Text(n).font(.system(size: 44, weight: .heavy, design: .rounded)).foregroundStyle(Color.count); Text(text).font(.subheadline).foregroundStyle(.secondary) }.frame(maxWidth: .infinity).accessibilityElement(children: .combine)
    }

    private var plan: String {
        let r = store.record, n = r.been.count, goal = store.travels.goal
        let dated = r.wanted.filter { (Record.thisYear...max(Record.thisYear, goal.year)).contains(r.planYear($0.id)) }.count
        if n >= goal.count { return "Goal of \(goal.count) reached." }
        if dated > 0 { return "Trips you have dated bring you to \(n + dated)" + (n + dated >= goal.count ? ", which gets you there." : ", \(goal.count - n - dated) short.") }
        return "\(goal.count - n) to go. Add a year to places you want to go to see your plan here."
    }

    private var years: [Year] {
        let r = store.record, been = r.been, want = r.wanted
        let went = Dictionary(grouping: been.filter { r.firstYear($0.id) != .max }) { r.firstYear($0.id) }, will = Dictionary(grouping: want.filter { r.planYear($0.id) != .max }) { r.planYear($0.id) }
        var total = been.count - went.values.reduce(0) { $0 + $1.count }
        return Set(went.keys).union(will.keys).sorted().map { y in
            total += (went[y]?.count ?? 0) + (y >= Record.thisYear ? will[y]?.count ?? 0 : 0)
            return Year(id: y, been: went[y] ?? [], planned: will[y] ?? [], total: total)
        }
    }
}

struct GoalEditor: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let goal = store.travels.goal, most = store.record.counted.count
        NavigationStack {
            Form {
                Picker("Countries", selection: Binding(get: { goal.count }, set: { n in store.setGoal { $0.count = n } })) { ForEach(1...most, id: \.self) { Text(verbatim: "\($0)").tag($0) } }.pickerStyle(.wheel)
                Picker("By the end of", selection: Binding(get: { goal.year }, set: { y in store.setGoal { $0.year = y } })) { ForEach(min(goal.year, Record.thisYear)...2100, id: \.self) { Text(verbatim: "\($0)").tag($0) } }
            }
            .navigationTitle("Your goal").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.medium])
    }
}
