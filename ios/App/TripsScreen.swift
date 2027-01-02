import SwiftUI
import MapKit

struct TripsScreen: View {
    @Environment(Store.self) private var store
    @State private var path: [String] = []
    @State private var adds = false
    @State private var showsTotals = false

    var body: some View {
        let trips = store.travels.trips.sorted { $0.order > $1.order }, lands = Set(trips.flatMap(\.countries).map(store.borders.visible)).count
        NavigationStack(path: $path) {
            List {
                if !trips.isEmpty {
                    Section {
                        HStack { figure(trips.count, trips.count == 1 ? "trip" : "trips"); Divider(); figure(lands, lands == 1 ? "country" : "countries") }.padding(.vertical, 4)
                    }
                }
                Section {
                    if trips.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Keep your trips").font(.headline)
                            Text("Name a trip, add its dates and your stops in order. Your trips are part of your backup.").foregroundStyle(.secondary)
                            Button("Add your first trip") { adds = true }.buttonStyle(.borderedProminent)
                        }
                        .padding(.vertical, 6)
                    }
                    ForEach(trips) { t in
                        NavigationLink(value: t.id) {
                            VStack(alignment: .leading, spacing: 5) {
                                Text(t.title).font(.headline)
                                if !t.when.isEmpty { Text(t.when).font(.subheadline.weight(.medium)) }
                                Text(t.way + (t.stops.isEmpty ? "" : ", \(t.stops.count.of("stop", "stops"))")).font(.subheadline).foregroundStyle(.secondary)
                                if !t.countries.isEmpty { FlowRow(spacing: 6) { ForEach(t.countries.prefix(12), id: \.self) { CountryBadge(id: store.borders.visible($0), size: 30) } } }
                            }
                            .padding(.vertical, 4)
                        }
                        .swipeActions { Button("Delete", role: .destructive) { store.deleteTrip(t.id) } }
                    }
                }
                if store.travels.options.showsTotals { Section { Button("My totals", systemImage: "chart.line.uptrend.xyaxis") { showsTotals = true } } }
            }
            .navigationTitle("Trips")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("New trip", systemImage: "plus") { adds = true } } }
            .navigationDestination(for: String.self) { TripDetail(id: $0) }
            .sheet(isPresented: $adds) { NewTrip { path = [$0] } }
            .sheet(isPresented: $showsTotals) { JourneyScreen() }
        }
    }

    private func figure(_ n: Int, _ text: String) -> some View {
        VStack(spacing: 2) { Text(verbatim: "\(n)").font(.system(size: 36, weight: .heavy, design: .rounded)).foregroundStyle(Color.count); Text(text).font(.subheadline).foregroundStyle(.secondary) }.frame(maxWidth: .infinity).accessibilityElement(children: .combine)
    }
}

private struct NewTrip: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let onAdd: (String) -> Void
    @State private var trip = Trip()

    var body: some View {
        NavigationStack {
            Form { TripFields(trip: $trip) }
                .navigationTitle("New trip").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) { Button("Add") { store.saveTrip(trip); dismiss(); onAdd(trip.id) } }
                }
        }
        .presentationDetents([.medium, .large])
    }
}

private struct TripFields: View {
    @Binding var trip: Trip

    var body: some View {
        TextField("Name, such as Summer in Japan", text: $trip.name)
        DayField(title: "Start", day: $trip.from)
        DayField(title: "End", day: $trip.to)
        if !trip.from.isEmpty, !trip.to.isEmpty, trip.to < trip.from { Text("The end date is before the start date.").font(.footnote).foregroundStyle(.red) }
    }
}

private struct DayField: View {
    let title: String
    @Binding var day: String

    var body: some View {
        Toggle(title + " date", isOn: Binding(get: { !day.isEmpty }, set: { day = $0 ? Trip.text(.now) : "" }))
        if let d = Trip.date(day) {
            DatePicker(title, selection: Binding(get: { d }, set: { day = Trip.text($0) }), displayedComponents: .date).environment(\.timeZone, TimeZone(identifier: "UTC")!)
        }
    }
}

struct TripDetail: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let id: String
    @State private var finds: Place?
    @State private var opened: Place?
    @State private var asks = false

    private struct Place: Identifiable { let id: Int }

    var body: some View {
        if let trip = store.travels.trips.first(where: { $0.id == id }) { list(trip) } else { ContentUnavailableView("This trip was deleted", systemImage: "suitcase") }
    }

    private func list(_ trip: Trip) -> some View {
        List {
            Section { TripFields(trip: Binding(get: { trip }, set: { store.saveTrip($0) })) }
            Section {
                ForEach(Array(trip.stops.enumerated()), id: \.element.id) { i, s in
                    if i > 0 {
                        HStack {
                            Label("\((s.way ?? .plane).name), about \(Int(trip.stops[i - 1].km(to: s).rounded()).formatted()) km", systemImage: (s.way ?? .plane).symbol).font(.subheadline).foregroundStyle(.secondary)
                            Spacer()
                            Button { finds = Place(id: i) } label: { Image(systemName: "plus.circle").font(.title3) }.buttonStyle(.borderless).accessibilityLabel("Add a stop between \(trip.stops[i - 1].name) and \(s.name)")
                        }
                        .listRowSeparator(.hidden)
                    }
                    Button { opened = Place(id: i) } label: {
                        HStack(spacing: 14) {
                            CountryBadge(id: store.borders.visible(s.country), size: 40)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.name).foregroundStyle(Color.primary)
                                let land = store.name(store.borders.visible(s.country))
                                if !land.isEmpty, land != s.name { Text(land).font(.subheadline).foregroundStyle(Color.secondary) }
                            }
                            Spacer()
                            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                        }
                    }
                }
                Button(trip.stops.isEmpty ? "Add the first stop" : "Add a stop", systemImage: "plus") { finds = Place(id: trip.stops.count) }
            } header: { Text(trip.stops.isEmpty ? "Stops" : "\(trip.stops.count.of("stop", "stops")), about \(Int(trip.km.rounded()).formatted()) km") } footer: { if trip.stops.count > 1 { Text("Distances are in a straight line.") } }
            if !trip.stops.isEmpty { Section { Button("Mark these as been on my map", systemImage: "checkmark.circle") { store.markTrip(trip) } } }
            Section { Button("Delete trip", systemImage: "trash", role: .destructive) { asks = true } }
        }
        .navigationTitle(trip.title).navigationBarTitleDisplayMode(.inline)
        .sheet(item: $finds) { p in StopFinder { store.addStop($0, to: id, at: p.id) } }
        .sheet(item: $opened) { p in StopEditor(trip: id, index: p.id) }
        .alert("Delete \(trip.title)?", isPresented: $asks) {
            Button("Cancel", role: .cancel) {}
            Button("Delete", role: .destructive) { store.deleteTrip(id); dismiss() }
        } message: { Text("The trip and its stops are removed.") }
    }
}

private struct StopEditor: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let trip: String
    let index: Int

    var body: some View {
        NavigationStack {
            if let t = store.travels.trips.first(where: { $0.id == trip }), t.stops.indices.contains(index) {
                let s = t.stops[index]
                Form {
                    Section("Name") { TextField("Name", text: Binding(get: { s.name }, set: { n in change { $0.stops[index].name = String(n.prefix(60)) } })) }
                    if index > 0 {
                        Section("How you got here") {
                            Picker("How you got here", selection: Binding(get: { s.way ?? .plane }, set: { w in change { $0.stops[index].way = w } })) {
                                ForEach(Way.allCases) { Label($0.name, systemImage: $0.symbol).tag($0) }
                            }
                            .pickerStyle(.inline).labelsHidden()
                        }
                    }
                    Section {
                        Button("Move up", systemImage: "arrow.up") { change { $0.stops.swapAt(index, index - 1) }; dismiss() }.disabled(index == 0)
                        Button("Move down", systemImage: "arrow.down") { change { $0.stops.swapAt(index, index + 1) }; dismiss() }.disabled(index >= t.stops.count - 1)
                        Button("Remove", systemImage: "trash", role: .destructive) { change { $0.stops.remove(at: index) }; dismiss() }
                    }
                }
                .navigationTitle("Stop \(index + 1) of \(t.stops.count)").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func change(_ edit: (inout Trip) -> Void) {
        guard var t = store.travels.trips.first(where: { $0.id == trip }), t.stops.indices.contains(index) else { return }
        edit(&t)
        store.saveTrip(t)
    }
}

/// Search for a stop, or put a pin on the map
struct StopFinder: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let onPick: (Stop) -> Void
    @State private var words = Launch.words
    @State private var found: [FoundPlace] = []
    @State private var looks = false
    @State private var pins = false

    var body: some View {
        NavigationStack {
            List {
                ForEach(found) { p in
                    Button { pick(p) } label: {
                        HStack(spacing: 14) {
                            CountryBadge(id: store.borders.visible(p.country), size: 36)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(p.name).foregroundStyle(Color.primary)
                                Text([p.kind, store.name(store.borders.visible(p.country))].filter { !$0.isEmpty }.joined(separator: ", ")).font(.subheadline).foregroundStyle(Color.secondary)
                            }
                        }
                    }
                }
                if looks { HStack { Spacer(); ProgressView(); Spacer() }.listRowSeparator(.hidden) }
                if !words.isEmpty, found.isEmpty, !looks { Text("Nothing found. Check the spelling, or put a pin on the map.").foregroundStyle(.secondary) }
                Section { Button("Put a pin on the map", systemImage: "mappin.and.ellipse") { pins = true } }
            }
            .searchable(text: $words, placement: .navigationBarDrawer(displayMode: .always), prompt: "City, island, beach or sight")
            .autocorrectionDisabled()
            .navigationTitle("Add a stop").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .task(id: words) {
                guard words.trimmingCharacters(in: .whitespaces).count > 1 else { found = []; return }
                try? await Task.sleep(for: .milliseconds(180))
                if Task.isCancelled { return }
                looks = true
                let got = await PlaceBook.shared.search(words, cities: store.atlas.cities, lands: Dictionary(store.atlas.countries.map { (PlaceBook.fold($0.name), $0.id) }, uniquingKeysWith: { a, _ in a }))
                if !Task.isCancelled { found = got; looks = false }
            }
            .sheet(isPresented: $pins) { PinMap { onPick($0); pins = false; dismiss() } }
        }
    }

    private func pick(_ p: FoundPlace) {
        var s = Stop(name: p.name, lon: p.lon, lat: p.lat, country: p.country)
        let plain = p.name.plain
        if let c = store.atlas.cities.first(where: { $0.country == p.country && $0.name.plain == plain && Stop(name: "", lon: $0.lon, lat: $0.lat).km(to: s) < 40 }) { s.place = "#\(c.id)" }
        onPick(s)
        dismiss()
    }
}

/// For places that are not in the list. Drag the map until the place is under the pin
private struct PinMap: View {
    @Environment(\.dismiss) private var dismiss
    let onPick: (Stop) -> Void
    @State private var name = ""
    @State private var middle = CLLocationCoordinate2D(latitude: 20, longitude: 30)
    @State private var camera = MapCameraPosition.region(MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 20, longitude: 30), span: MKCoordinateSpan(latitudeDelta: 90, longitudeDelta: 90)))

    var body: some View {
        NavigationStack {
            Map(position: $camera)
                .mapStyle(.hybrid)
                .onMapCameraChange(frequency: .continuous) { middle = $0.region.center }
                .overlay { Image(systemName: "mappin").font(.system(size: 40, weight: .bold)).foregroundStyle(Color.been).shadow(radius: 3).offset(y: -20).allowsHitTesting(false).accessibilityHidden(true) }
                .safeAreaInset(edge: .bottom) {
                    VStack(spacing: 10) {
                        TextField("Name of the place", text: $name).textFieldStyle(.roundedBorder)
                        Button { onPick(Stop(name: String(name.trimmingCharacters(in: .whitespaces).prefix(60)), lon: middle.longitude, lat: middle.latitude, country: WorldShapes.shared.shape(lon: middle.longitude, lat: middle.latitude) ?? "")) } label: { Text("Add this stop").frame(maxWidth: .infinity) }
                            .buttonStyle(.borderedProminent).controlSize(.large).disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                        Text("The map is from Apple and needs internet.").font(.footnote).foregroundStyle(.secondary)
                    }
                    .padding().background(.regularMaterial)
                }
                .navigationTitle("Put a pin on the map").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }
}
