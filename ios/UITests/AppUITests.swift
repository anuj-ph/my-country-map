import XCTest

final class AppUITests: XCTestCase {
    private func open(_ args: String...) -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = args
        app.launch()
        return app
    }

    func testTickingACountryAndUndoing() {
        let app = open("-demo", "demo", "-tab", "places")
        let algeria = app.buttons["Been to Algeria"]
        XCTAssertTrue(algeria.waitForExistence(timeout: 20))
        algeria.tap()
        XCTAssertTrue(app.staticTexts["Algeria marked as been"].waitForExistence(timeout: 5))
        XCTAssertTrue(algeria.isSelected)
        app.buttons["Undo"].tap()
        XCTAssertFalse(algeria.isSelected)
    }

    func testABadgeOpens() {
        let app = open("-demo", "demo", "-tab", "badges")
        let continents = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Continents, Platinum'")).firstMatch
        XCTAssertTrue(app.staticTexts["Your level"].waitForExistence(timeout: 20))
        for _ in 0..<6 where !(continents.exists && continents.isHittable) { app.swipeUp() }
        XCTAssertTrue(continents.waitForExistence(timeout: 5))
        continents.tap()
        XCTAssertTrue(app.staticTexts["Every level earned"].exists || app.staticTexts["1 more for diamond"].waitForExistence(timeout: 5))
    }

    /// Six photos with places in them were added to the simulator first
    func testPhotosSuggestCountries() {
        let app = open("-demo", "demo", "-screen", "photos")
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons["Allow Full Access"]
        if allow.waitForExistence(timeout: 15) { allow.tap() }
        XCTAssertTrue(app.staticTexts["South Africa"].waitForExistence(timeout: 20))
        XCTAssertTrue(app.staticTexts["Philippines"].exists)
        XCTAssertFalse(app.staticTexts["France"].exists, "Already added with those years")
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Add ' AND label ENDSWITH 'countries'")).firstMatch.tap()
        XCTAssertFalse(app.staticTexts["South Africa"].waitForExistence(timeout: 2))
    }
}
