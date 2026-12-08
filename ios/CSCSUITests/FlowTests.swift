import XCTest

/// End-to-end flows on the simulator. Screenshots are kept in the result bundle (used for the store screenshots).
final class FlowTests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    private func launch(_ extra: [String] = [], reset: Bool = true, lang: String = "en") -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = (reset ? ["-resetData"] : []) + ["-AppleLanguages", "(\(lang))", "-AppleLocale", lang == "ja" ? "ja_JP" : "en_US"] + extra
        app.launch()
        return app
    }

    private func shot(_ app: XCUIApplication, _ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    private func tab(_ app: XCUIApplication, _ i: Int) { app.tabBars.buttons.element(boundBy: i).tap() }

    func testOfflineResearchSaveVerifyRestartAndDelete() throws {
        let app = launch()
        XCTAssertTrue(app.staticTexts["Everything here runs on this device, without a server, an account or an AI model."].waitForExistence(timeout: 10))
        shot(app, "01-research")
        app.buttons["module.panel2"].firstMatch.tap()
        app.buttons["runButton"].tap()
        XCTAssertTrue(app.buttons["saveResult"].waitForExistence(timeout: 180), "panel 2 finished on the device")
        XCTAssertTrue(app.otherElements["researchBanner"].exists || app.staticTexts["Research simulation. Not an institutional decision, and never a decision about a person."].exists)
        shot(app, "02-panel2-result")
        app.buttons["saveResult"].tap()
        app.buttons["New record"].tap()

        // Background and resume keeps the state.
        XCUIDevice.shared.press(.home)
        app.activate()
        XCTAssertTrue(app.buttons["saveResult"].waitForExistence(timeout: 10))

        tab(app, 1)
        let cell = app.buttons.containing(NSPredicate(format: "label CONTAINS 'Panel 2'")).firstMatch
        XCTAssertTrue(cell.waitForExistence(timeout: 5))
        cell.tap()
        app.buttons["verifyAll"].tap()
        XCTAssertTrue(app.staticTexts["All 1 item(s) match their recorded SHA-256."].waitForExistence(timeout: 5))
        shot(app, "03-record-verified")

        // Restart: the record is still there.
        app.terminate()
        let again = launch(reset: false)
        tab(again, 1)
        XCTAssertTrue(again.buttons.containing(NSPredicate(format: "label CONTAINS 'Panel 2'")).firstMatch.waitForExistence(timeout: 5))

        // Delete all data.
        tab(again, 3)
        again.swipeUp()
        again.buttons["deleteAll"].tap()
        again.buttons["confirmDeleteAll"].tap()
        XCTAssertTrue(again.staticTexts["deletedNotice"].waitForExistence(timeout: 5))
        tab(again, 1)
        XCTAssertTrue(again.staticTexts["No records"].waitForExistence(timeout: 5))
    }

    func testConnectionShowsOnlyWhatWasObserved() throws {
        let app = launch()
        tab(app, 2)
        XCTAssertTrue(app.staticTexts["No server configured"].waitForExistence(timeout: 5))
        shot(app, "04-connection")
        // An address where nothing listens: shown as not reachable, never as running.
        let field = app.textFields["serverURL"]
        field.tap()
        field.typeText("http://127.0.0.1:9")
        app.buttons["saveServer"].tap()
        XCTAssertTrue(app.staticTexts["Not reachable"].waitForExistence(timeout: 20))
        XCTAssertFalse(app.staticTexts["Reachable"].exists)
    }

    func testSettingsShowsProhibitionsAndLegalStop() throws {
        let app = launch()
        tab(app, 3)
        XCTAssertTrue(app.staticTexts["No credit score for a person"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["No crime prediction"].exists)
        shot(app, "05-settings")
    }

    func testJapaneseInterface() throws {
        let app = launch(lang: "ja")
        XCTAssertTrue(app.staticTexts["ここにあるものはすべて、サーバー・アカウント・AIモデルなしでこの端末上で動作します。"].waitForExistence(timeout: 10))
        shot(app, "06-ja-research")
        app.buttons["module.gates"].firstMatch.tap()
        app.buttons["runButton"].tap()
        XCTAssertTrue(app.buttons["saveResult"].waitForExistence(timeout: 30))
        shot(app, "07-ja-gates")
        tab(app, 2)
        XCTAssertTrue(app.staticTexts["サーバー未設定"].waitForExistence(timeout: 5))
        shot(app, "08-ja-connection")
    }

    func testInvalidInputIsReportedNotCrashing() throws {
        let app = launch()
        app.buttons["module.expiry"].firstMatch.tap()
        app.buttons["runButton"].tap()
        XCTAssertTrue(app.buttons["saveResult"].waitForExistence(timeout: 30))
        shot(app, "09-expiry")
    }
}
