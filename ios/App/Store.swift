import SwiftUI
import WidgetKit

/// Holds the person's travels, applies changes and saves them.
@MainActor @Observable
final class Store {
    nonisolated static let group = "group.anujph.countrymap"

    let atlas = Atlas.shared
    private(set) var travels: Travels
    private(set) var borders: Borders
    private(set) var record: Record
    private(set) var badges: [Badge]
    /// A short message, with a way back when a change can be undone
    private(set) var notice: Notice?
    var newBadge: Badge?
    private(set) var saveFailed = false
    /// The saved file could not be read, so nothing may be written over it
    private(set) var damaged: Data?
    let file: URL?

    struct Notice: Identifiable, Equatable {
        let id = UUID()
        let text: String
        var undo: Travels?
        var after: Travels?
        static func == (a: Notice, b: Notice) -> Bool { a.id == b.id }
    }

    nonisolated static var folder: URL {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) ?? URL.documentsDirectory
    }

    init(file: URL? = Store.folder.appending(path: "travels.json"), start: Travels? = nil) {
        self.file = file
        var t = start ?? Travels()
        var bad: Data?
        // Only a file that is not there means a first start. One that is there but can't be read is kept, and editing waits
        if start == nil, let file {
            do {
                let data = try Data(contentsOf: file)
                if let d = try? Travels.decode(data, atlas: Atlas.shared) { t = d.travels } else { bad = data }
            } catch CocoaError.fileReadNoSuchFile { } catch { bad = Data() }
        }
        damaged = bad
        let b = Borders(atlas: Atlas.shared, options: t.options), r = Record(atlas: Atlas.shared, borders: b, travels: t)
        travels = t
        borders = b
        record = r
        badges = r.badges
    }

    // MARK: Saving

    private func set(_ new: Travels, _ text: String? = nil, canUndo: Bool = true) {
        guard damaged == nil else { return say("Editing is paused until your saved travels open.") }
        let old = travels, rulesChanged = new.options != old.options || new.goal.countsAll != old.goal.countsAll
        guard new != old else { return }
        travels = new
        if new.options != old.options { borders = Borders(atlas: atlas, options: new.options) }
        let most = borders.counted(all: new.goal.countsAll).count
        if travels.goal.count > most { travels.goal.count = most }
        record = Record(atlas: atlas, borders: borders, travels: travels)
        let before = Dictionary(uniqueKeysWithValues: badges.map { ($0.id, $0.reached) })
        badges = record.badges
        if !rulesChanged, let won = badges.filter({ $0.reached > before[$0.id] ?? 0 }).max(by: { $0.current!.tier < $1.current!.tier }) { newBadge = won }
        save()
        if let text { notice = Notice(text: text, undo: canUndo ? old : nil, after: travels) }
    }

    func save() {
        guard let file, damaged == nil else { return }
        do {
            try travels.encoded().write(to: file, options: .atomic)
            saveFailed = false
        } catch { saveFailed = true }
        WidgetPicture.update(record)
    }

    func say(_ text: String) { notice = Notice(text: text) }
    func clearNotice(_ id: UUID) { if notice?.id == id { notice = nil } }
    func undo(_ n: Notice) {
        if let u = n.undo, travels == n.after { set(u); newBadge = nil }
        notice = nil
    }

    // MARK: Countries

    func name(_ id: String) -> String { atlas.countryByID[id]?.name ?? "" }

    /// What a change would take away, worded for a question. Nil when nothing is lost.
    func loss(_ id: String, to status: Status?) -> String? {
        guard let v = record.visit(id), v.status != status else { return nil }
        var lose: [String] = []
        if v.status == .been {
            let c = record.cities(in: id).count, s = sites(onlyIn: id).count
            if c > 0 { lose.append(c.of("city", "cities")) }
            if s > 0 { lose.append(s.of("place", "places")) }
            if !v.years.isEmpty { lose.append("your years") }
        } else {
            let plan = status == .been ? v.years.filter { $0 != Record.thisYear } : v.years
            if !plan.isEmpty { lose.append("your plan for \(plan.map(String.init).formatted(.list(type: .and)))") }
        }
        if status == nil, !v.note.isEmpty { lose.append("your note") }
        return lose.isEmpty ? nil : "This also removes \(lose.formatted(.list(type: .and)))."
    }

    private func sites(onlyIn id: String) -> [String] { travels.seen.filter { record.countries(of: atlas.siteByID[$0]!) == [id] } }

    /// Marks a country as been. A plan's other years were never visited.
    private func visited(_ id: String, _ t: inout Travels) {
        var v = record.visit(id) ?? Visit(status: .been)
        if v.status == .want { v.years = v.years.filter { $0 == Record.thisYear } }
        v.status = .been
        if atlas.rules.parts.contains(id), let uk = t.places["GB"], uk.status == .been { // move the UK visit to this nation
            v.years = Array(Set(v.years + uk.years)).sorted()
            v.visits = max(v.visits, uk.visits)
            if !uk.note.isEmpty, uk.note != v.note { v.note = [uk.note, v.note].filter { !$0.isEmpty }.joined(separator: "\n\n") }
            t.places["GB"] = nil
        }
        t.places[id] = v
    }

    func setStatus(_ id: String, _ status: Status?) {
        let was = record.status(id)
        guard was != status else { return }
        var t = travels
        if status == .been { visited(id, &t) } else {
            let gone = Set(sites(onlyIn: id)), cities = Set(record.cities(in: id).map(\.id)), note = record.visit(id)?.note ?? ""
            borders.children[id]?.forEach { t.places[$0] = nil }
            t.places[id] = status.map { Visit(status: $0, note: note) }
            t.cities.removeAll(where: cities.contains)
            t.seen.removeAll(where: gone.contains)
            for (k, v) in t.log where v.country.map(borders.visible) == id { t.log[k]?.country = nil }
            tidy(&t)
        }
        let n = name(id)
        set(t, status == .been ? "\(n) marked as been" : status == .want ? "\(n) is on your list" : "\(n) cleared")
    }

    func toggleYear(_ id: String, _ year: Int) {
        guard var v = record.visit(id) else { return }
        v.years = v.years.contains(year) ? v.years.filter { $0 != year } : (v.years + [year]).sorted()
        var t = travels
        t.places[id] = v
        set(t)
    }

    func setVisits(_ id: String, _ count: Int) {
        guard var v = record.visit(id), v.status == .been, let was = record.level(id) else { return }
        let fewest = record.fewestVisits(id)
        v.visits = count > fewest ? min(999, count) : 0
        var t = travels
        t.places[id] = v
        set(t)
        if let now = record.level(id), now > was { say("\(name(id)): \(Record.levelName(now))") }
    }

    func setNote(_ id: String, _ note: String) {
        guard var v = record.visit(id), v.note != note else { return }
        v.note = String(note.prefix(5000))
        var t = travels
        t.places[id] = v
        set(t)
    }

    /// Marks several countries at once, such as those found in photos
    func add(_ found: [(id: String, years: [Int])]) {
        var t = travels
        for f in found {
            visited(f.id, &t)
            t.places[f.id]!.years = Array(Set(t.places[f.id]!.years + f.years)).sorted()
        }
        set(t, "\(found.count.of("country", "countries")) added")
    }

    // MARK: Cities and places

    func toggleCity(_ c: City) {
        var t = travels
        let home = borders.visible(c.country), first = record.status(home) != .been
        if t.cities.contains(c.id) {
            t.cities.removeAll { $0 == c.id }
            return set(t, "\(c.fullName) removed")
        }
        t.cities.append(c.id)
        visited(home, &t)
        set(t, first ? "\(c.fullName) added, \(name(home)) marked as been" : "\(c.fullName) added")
    }

    func setSite(_ s: Site, _ status: Status?) {
        var t = travels
        t.seen.removeAll { $0 == s.id }
        t.wish.removeAll { $0 == s.id }
        // A plan's years were never visited, and a past visit is not a plan
        let years = status == .been ? (t.log[s.id]?.years ?? []).filter { $0 == Record.thisYear } : []
        t.log[s.id] = years.isEmpty ? nil : SiteVisit(years: years)
        if status == .want { t.wish.append(s.id) }
        if status == .been {
            t.seen.append(s.id)
            let homes = record.countries(of: s)
            if homes.count == 1 { visited(homes[0], &t) }
        }
        set(t, status == nil ? "\(s.name) removed" : "\(s.name): \(status == .been ? "Been" : "Want to go")")
    }

    func toggleYear(_ s: Site, _ year: Int) {
        var t = travels, v = t.log[s.id] ?? SiteVisit()
        v.years = v.years.contains(year) ? v.years.filter { $0 != year } : (v.years + [year]).sorted()
        t.log[s.id] = v == SiteVisit() ? nil : v
        if record.siteStatus(s.id) == .been, let c = record.country(of: s), v.years.contains(year), var p = record.visit(c), p.status == .been, !p.years.contains(year) {
            p.years = (p.years + [year]).sorted()
            t.places[c] = p
        }
        set(t)
    }

    func setCountry(_ s: Site, _ id: String?) {
        var t = travels, v = t.log[s.id] ?? SiteVisit()
        v.country = id
        t.log[s.id] = v == SiteVisit() ? nil : v
        if let id, record.siteStatus(s.id) == .been { visited(id, &t) }
        set(t)
    }

    private func tidy(_ t: inout Travels) {
        let marked = Set(t.seen + t.wish)
        t.log = t.log.filter { marked.contains($0) && $1 != SiteVisit() }
    }

    // MARK: Travel pages and trips

    func toggleTick(_ key: String) {
        var t = travels
        if t.ticks.contains(key) { t.ticks.removeAll { $0 == key } } else { t.ticks.append(key) }
        set(t)
    }

    func saveTrip(_ trip: Trip) {
        var t = travels, new = trip
        new.name = String(new.name.prefix(60))
        if !new.from.isEmpty || !new.to.isEmpty { new.year = 0 }
        if let i = t.trips.firstIndex(where: { $0.id == trip.id }) { t.trips[i] = new } else if t.trips.count < 200 { t.trips.append(new) } else { return say("You can keep up to 200 trips.") }
        set(t)
    }

    func deleteTrip(_ id: String) {
        guard let trip = travels.trips.first(where: { $0.id == id }) else { return }
        var t = travels
        t.trips.removeAll { $0.id == id }
        set(t, "\(trip.title) deleted")
    }

    func addStop(_ stop: Stop, to id: String, at i: Int) {
        guard var trip = travels.trips.first(where: { $0.id == id }), trip.stops.count < 200 else { return }
        var s = stop
        let at = min(i, trip.stops.count)
        if at > 0 { s.way = s.guess(from: trip.stops[at - 1]) }
        trip.stops.insert(s, at: at)
        if at + 1 < trip.stops.count { trip.stops[at + 1].way = trip.stops[at + 1].guess(from: s) }
        saveTrip(trip)
    }

    /// Ticks the countries and cities of a trip, with its year
    func markTrip(_ trip: Trip) {
        var t = travels
        let year = Int(trip.order.prefix(4)) ?? 0
        for s in trip.stops {
            let c = borders.visible(s.country)
            guard atlas.countryByID[c] != nil else { continue }
            if record.status(c) != .been, t.places[c]?.status != .been { visited(c, &t) }
            if year > 0, year <= Record.thisYear, var v = t.places[c] ?? record.visit(c), !v.years.contains(year) { v.years = (v.years + [year]).sorted(); t.places[c] = v }
            if let n = s.cityID, atlas.cityByID[n] != nil, !t.cities.contains(n) { t.cities.append(n) }
            if atlas.siteByID[s.place] != nil, !t.seen.contains(s.place) { t.seen.append(s.place); t.wish.removeAll { $0 == s.place } }
        }
        set(t, "\(trip.title) added to your map")
    }

    // MARK: Settings and backups

    func setGoal(_ change: (inout Goal) -> Void) { var t = travels; change(&t.goal); set(t) }
    func setOptions(_ change: (inout Options) -> Void) { var t = travels; change(&t.options); set(t) }

    func readBackup(_ data: Data) throws -> (travels: Travels, skipped: Int) { try Travels.decode(data, atlas: atlas) }

    func restore(_ t: Travels) {
        if let old = damaged, let file {
            // A copy of the old file comes first. Without one, nothing is replaced
            do { try (old.isEmpty ? Data(contentsOf: file) : old).write(to: file.deletingLastPathComponent().appending(path: "damaged-travels.json"), options: .atomic) }
            catch { return say("The old file could not be copied, so nothing was replaced. Free up some space or restart your iPhone, then try again.") }
            damaged = nil
            if t == travels { save(); if saveFailed { damaged = old }; newBadge = nil; return }
        }
        set(t, "Restored \(t.places.count.of("country", "countries"))")
        newBadge = nil
    }
}
