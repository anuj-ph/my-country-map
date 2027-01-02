import XCTest
@testable import MyCountryMap

@MainActor
final class AppTests: XCTestCase {
    private let atlas = Atlas.shared

    private func file(_ name: String, in bundle: Bundle? = nil) -> Data {
        try! Data(contentsOf: (bundle ?? Bundle(for: AppTests.self)).url(forResource: name, withExtension: "json")!)
    }
    private var demo: Data { file("demo", in: .main) }
    private func store(_ data: Data? = nil) -> Store { Store(file: nil, start: data.map { try! Travels.decode($0, atlas: atlas).travels } ?? Travels()) }

    func testListsAreComplete() {
        let s = store()
        XCTAssertEqual(s.record.counted.count, 195)
        s.setGoal { $0.countsAll = true }
        XCTAssertEqual(s.record.counted.count, 250)
        XCTAssertEqual(atlas.setByID["unesco"]!.places.count, 1273)
        XCTAssertEqual(atlas.cities.count, 7514)
        for site in atlas.sites { XCTAssertFalse(SVGPath.path(site.icon).isEmpty, site.name) }
    }

    func testTotalsCanBeTurnedOff() throws {
        let s = store(demo)
        XCTAssertTrue(s.travels.options.showsTotals)
        s.setOptions { $0.showsTotals = false }
        XCTAssertFalse(try Travels.decode(s.travels.encoded(), atlas: atlas).travels.options.showsTotals)
        s.setOptions { $0.showsTotals = true }
        XCTAssertFalse(String(decoding: try s.travels.encoded(), as: UTF8.self).contains("nums"))
    }

    /// The Android app's own answers for the same trips, recorded from it
    func testBadgesAndTotalsMatchAndroid() throws {
        let android = try JSONSerialization.jsonObject(with: file("android-results")) as! [String: [String: Any]]
        for (name, data) in [("demo", demo), ("other", file("other"))] {
            let r = store(data).record, want = android[name]!
            XCTAssertEqual(r.been.count, want["count"] as? Int, name)
            XCTAssertEqual(r.counted.count, want["of"] as? Int, name)
            XCTAssertEqual(r.badges.map { "\($0.id), \($0.current?.name ?? "not earned yet"), \($0.summary)" }, want["badges"] as? [String])
            let continents = atlas.rules.continents.map { k in
                let all = r.counted(in: k)
                return "\(all.filter { r.status($0.id) == .been }.count)/\(all.count)"
            }
            XCTAssertEqual(continents, (want["continents"] as! [String]).map { $0.split(separator: " ").dropLast().last.map(String.init)! }, name)
        }
    }

    func testBackupsSurviveARoundTrip() throws {
        for data in [demo, file("other")] {
            let first = try Travels.decode(data, atlas: atlas)
            XCTAssertEqual(first.skipped, 0)
            XCTAssertEqual(try Travels.decode(first.travels.encoded(), atlas: atlas).travels, first.travels)
        }
    }

    func testTicksAreKept() throws {
        var t = Travels()
        t.ticks = ["IN.masaladosa", "JP.sushi"]
        XCTAssertEqual(try Travels.decode(t.encoded(), atlas: atlas).travels.ticks, t.ticks)
    }

    func testTripsSurviveABackupAndMarkTheMap() throws {
        let s = store()
        var t = Trip()
        t.name = "Japan"; t.from = "2025-04-01"; t.to = "2025-04-10"
        s.saveTrip(t)
        let tokyo = atlas.cities[0]
        s.addStop(Stop(name: "Tokyo", lon: tokyo.lon, lat: tokyo.lat, country: "JP", place: "#\(tokyo.id)"), to: t.id, at: 0)
        s.addStop(Stop(name: "Paris", lon: 2.35, lat: 48.86, country: "FR"), to: t.id, at: 1)
        XCTAssertEqual(s.travels.trips[0].stops[1].way, .plane)
        XCTAssertEqual(s.travels.trips[0].km, 9710, accuracy: 60)
        XCTAssertEqual(try Travels.decode(s.travels.encoded(), atlas: atlas).travels, s.travels)
        s.markTrip(s.travels.trips[0])
        XCTAssertEqual(s.record.visit("JP")?.years, [2025])
        XCTAssertEqual(s.travels.cities, [tokyo.id])
        s.deleteTrip(t.id)
        XCTAssertTrue(s.travels.trips.isEmpty)
        s.undo(s.notice!)
        XCTAssertEqual(s.travels.trips.count, 1)
    }

    func testTheBigPlaceListIsSearched() async {
        let paris = await PlaceBook.shared.search("paris", cities: atlas.cities)
        XCTAssertEqual(paris.first?.country, "FR")
        let beach = await PlaceBook.shared.search("papaya beach el nido", cities: atlas.cities)
        XCTAssertEqual(beach.first?.country, "PH")
        let accents = await PlaceBook.shared.search("sao paulo")
        XCTAssertEqual(accents.first?.country, "BR")
        let named = await PlaceBook.shared.search("santa cruz bolivia", cities: atlas.cities, lands: ["bolivia": "BO"])
        XCTAssertEqual(named.first?.country, "BO")
    }

    func testTravelPagesAndGuideAreRead() {
        let book = TravelBook.shared
        for c in store().record.counted { XCTAssertGreaterThan(book.pages[c.id]?.food.count ?? 0, 2, c.name) }
        XCTAssertEqual(book.pages["IN"]?.speaks.count, 10)
        for l in book.languages.values { XCTAssertEqual(l.phrases.count, 40, l.name) }
        XCTAssertEqual(TravelBook.slug("Ta’ameya & Phở"), "taameyaandpho")
        XCTAssertGreaterThan(GuidePage.all.count, 20)
    }

    func testBadFilesAreRefused() {
        for text in ["", "[]", "{\"places\":{}}", "{\"app\":\"country-map\",\"v\":9,\"places\":{}}"] { XCTAssertThrowsError(try Travels.decode(Data(text.utf8), atlas: atlas), text) }
    }

    func testAnUnreadableFileIsNeverOverwritten() throws {
        let url = FileManager.default.temporaryDirectory.appending(path: "\(UUID()).json"), bad = Data("{broken".utf8)
        try bad.write(to: url)
        let s = Store(file: url)
        s.setStatus("FR", .been)
        XCTAssertNil(s.record.status("FR"))
        XCTAssertEqual(try Data(contentsOf: url), bad)
        s.restore(Travels())
        s.setStatus("FR", .been)
        XCTAssertEqual(Store(file: url).record.status("FR"), .been)
    }

    func testCitiesAndPlacesMarkTheirCountry() {
        let s = store(), tokyo = atlas.cities[0]
        s.toggleCity(tokyo)
        XCTAssertEqual(s.record.status("JP"), .been)
        s.setSite(atlas.siteByID["u252"]!, .been)
        XCTAssertEqual(s.record.status("IN"), .been)
        XCTAssertNotNil(s.loss("JP", to: nil))
        s.setStatus("JP", nil)
        XCTAssertTrue(s.travels.cities.isEmpty)
        s.undo(s.notice!)
        XCTAssertEqual(s.travels.cities, [tokyo.id])
    }

    func testAPlansOldYearsAreNotVisits() {
        let s = store()
        s.setStatus("BR", .want)
        s.toggleYear("BR", Record.thisYear + 2)
        XCTAssertNotNil(s.loss("BR", to: .been))
        s.setStatus("BR", .been)
        XCTAssertEqual(s.record.visit("BR")?.years, [])
    }

    func testBordersFollowTheChoice() {
        let s = store()
        s.setStatus("TW", .been)
        XCTAssertEqual(s.record.status("TW"), .been)
        s.setOptions { $0.disputes["TW"] = "CN" }
        XCTAssertEqual(s.record.status("CN"), .been)
        XCTAssertFalse(s.borders.shown.contains { $0.id == "TW" })
        s.setOptions { $0.ukNations = true }
        XCTAssertTrue(s.borders.shown.contains { $0.id == "XWA" })
        XCTAssertFalse(s.borders.shown.contains { $0.id == "GB" })
    }

    func testVisitsAndHomeSetTheLevel() throws {
        let s = store()
        s.setStatus("JP", .been)
        XCTAssertEqual(s.record.visits("JP"), 1)
        XCTAssertEqual(s.record.level("JP"), 0)
        for (n, level) in [(2, 0), (3, 1), (5, 2), (10, 3), (15, 4), (40, 4)] {
            s.setVisits("JP", n)
            XCTAssertEqual(s.record.level("JP"), level, "\(n) visits")
        }
        XCTAssertEqual(try Travels.decode(s.travels.encoded(), atlas: atlas).travels.places["JP"]?.visits, 40)
        s.setVisits("JP", 1)
        for y in 2020...2022 { s.toggleYear("JP", y) }
        XCTAssertEqual(s.record.visits("JP"), 3, "A visit for each year")
        s.setOptions { $0.home = "JP" }
        XCTAssertEqual(s.record.level("JP"), Record.homeLevel)
        s.setStatus("FR", .been)
        s.setVisits("FR", 20)
        XCTAssertEqual(s.record.bestKnown.map(\.id), ["JP", "FR"], "Home is first")
        s.setOptions { $0.home = "" }
        XCTAssertEqual(s.record.level("JP"), 1)
        XCTAssertNil(s.record.level("BR"))
    }

    func testEveryCountryHasAFlagPicture() {
        for c in atlas.countries where !CountryMedal.exists(c.id) { XCTFail("No flag for \(c.name)") }
    }

    func testPhotosLandInTheRightCountry() {
        let b = store().borders, world = WorldShapes.shared
        for (lon, lat, id) in [(2.35, 48.86, "FR"), (151.21, -33.86, "AU"), (72.88, 19.08, "IN"), (120.98, 14.6, "PH"), (-73.99, 40.75, "US"), (28.05, -29.6, "LS"), (12.4539, 41.9022, "VA"), (12.4922, 41.8902, "IT"), (103.82, 1.35, "SG"), (179.0, -17.8, "FJ"), (-62.0, -64.8, "AQ")] {
            XCTAssertEqual(world.shape(lon: lon, lat: lat).map(b.visible), id, "\(lon), \(lat)")
        }
        XCTAssertNil(world.shape(lon: -30, lat: 30), "The middle of the Atlantic")
    }

    func testMostCitiesAreInsideTheirCountry() {
        let b = store().borders
        let wrong = atlas.cities.prefix(1500).filter { c in WorldShapes.shared.shape(lon: c.lon, lat: c.lat).map(b.visible) != b.visible(c.country) }
        XCTAssertLessThan(wrong.count, 20, wrong.map(\.name).joined(separator: ", "))
    }

    func testIconPathsAreRead() {
        XCTAssertEqual(SVGPath.path("M2 3h4v5H2z").boundingRect, CGRect(x: 2, y: 3, width: 4, height: 5))
        let circle = SVGPath.path("M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0").boundingRect
        XCTAssertEqual(circle.width, 18, accuracy: 0.05)
        XCTAssertEqual(circle.height, 18, accuracy: 0.05)
    }
}
