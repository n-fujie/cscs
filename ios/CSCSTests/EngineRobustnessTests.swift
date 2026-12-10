import XCTest
import CryptoKit
#if SWIFT_PACKAGE
@testable import CSCSCore
#else
@testable import CSCS
#endif

/// Robustness of the bundled engine as the app runs it (JavaScriptCore), and number-for-number parity with Node.
final class EngineRobustnessTests: XCTestCase {
    let engine = Engine.shared

    private func fixtureURL() throws -> URL {
        #if SWIFT_PACKAGE
        return try XCTUnwrap(Bundle.module.url(forResource: "engine-parity", withExtension: "json", subdirectory: "Fixtures"))
        #else
        let b = Bundle(for: Self.self)
        return try XCTUnwrap(b.url(forResource: "engine-parity", withExtension: "json", subdirectory: "Fixtures") ?? b.url(forResource: "engine-parity", withExtension: "json"))
        #endif
    }

    /// Every case of ios/CSCSTests/Fixtures/engine-parity.json (written by `node ios/Engine/stress.mjs --fixture`)
    /// gives byte-identical canonical output in JavaScriptCore: same numbers, same order, same text.
    func testJavaScriptCoreMatchesNodeNumberForNumber() async throws {
        let data = try Data(contentsOf: fixtureURL())
        let fx = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        let cases = try XCTUnwrap(fx["cases"] as? [[String: Any]])
        XCTAssertGreaterThanOrEqual(cases.count, 40)
        var mismatches: [String] = []
        for c in cases {
            let op = c["op"] as! String, args = c["args"] as! String, expected = c["sha256"] as! String
            let maybe = await engine.canonical(op, argsJSON: args)
            let text = try XCTUnwrap(maybe, op)
            let got = SHA256.hash(data: Data(text.utf8)).map { String(format: "%02x", $0) }.joined()
            if got != expected { mismatches.append("\(op) \(args.prefix(60)) (\(text.utf8.count) vs \(c["bytes"] ?? "?") bytes)") }
        }
        XCTAssertEqual(mismatches, [], "JavaScriptCore differs from Node")
    }

    /// Malformed input is refused with a readable `invalid_input` message for every module; nothing crashes.
    func testMalformedInputIsRefusedEverywhere() async {
        for m in Catalogue.shared.modules {
            for bad in ["[]", "null", "1", "{bad", "{\"x\":1e999}"] {
                let r = await engine.run(m.op, argsJSON: bad)
                XCTAssertFalse(r.ok, "\(m.op) accepted \(bad)")
                XCTAssertTrue(r.error?.hasPrefix("invalid_input") ?? false, "\(m.op) \(bad): \(r.error ?? "")")
            }
        }
    }

    /// Values outside the published bounds are refused, never clamped silently.
    func testOutOfBoundsIsRefusedNotClamped() async {
        let cases: [(String, String)] = [
            ("recourse.panel1", #"{"seeds":17}"#), ("recourse.panel1", #"{"seeds":0}"#),
            ("recourse.panel2", #"{"seeds":9}"#), ("recourse.panel2", #"{"profiles":["nope"]}"#),
            ("integration.compare", #"{"seeds":1000000000}"#),
            ("rcs.simulate", #"{"config":{"seeds":[]}}"#), ("rcs.simulate", #"{"config":{"researchers":100000}}"#),
            ("rcs.simulate", #"{"config":{"unknown":1}}"#),
            ("wdt.compute", #"{"a":[2,0,0],"wage":1,"decay":0,"renewal":0,"transition":0}"#),
            ("msoi.relation", #"{"fromShape":"a","fromMs":["MS2"],"toShape":"b","toMs":["MS5"],"kind":"enabling","status":"supported"}"#),
            ("constitution.rdtCdt", #"{}"#),
        ]
        for (op, args) in cases {
            let r = await engine.run(op, argsJSON: args)
            XCTAssertFalse(r.ok, "\(op) ran with \(args)")
            XCTAssertTrue(r.error?.hasPrefix("invalid_input") ?? false, "\(op): \(r.error ?? "")")
        }
    }

    /// Seeded simulations reproduce exactly with the same seed and change with another.
    func testSeedsReproduceAndDiffer() async throws {
        for (op, a, b) in [("recourse.panel1", #"{"seeds":1}"#, #"{"seeds":2}"#), ("rsrs.compare", #"{"seed":1}"#, #"{"seed":2}"#),
                           ("rcs.simulate", #"{"config":{"seeds":[1],"researchers":60,"periods":8}}"#, #"{"config":{"seeds":[2],"researchers":60,"periods":8}}"#)] {
            let x1 = await engine.canonical(op, argsJSON: a), x2 = await engine.canonical(op, argsJSON: a), y = await engine.canonical(op, argsJSON: b)
            XCTAssertNotNil(x1); XCTAssertEqual(x1, x2, op); XCTAssertNotEqual(x1, y, op)
        }
    }

    /// A stopped run keeps the engine busy until its computation really ends (JavaScriptCore cannot interrupt a
    /// script). Meanwhile the state says so and every new run is refused, so no second computation starts or queues.
    func testStoppedRunHoldsEngineAndRefusesDuplicates() async throws {
        let abandoned = Task { await engine.run("recourse.panel1", argsJSON: #"{"seeds":6}"#) }
        var busy = false
        for _ in 0..<200 where !busy {
            busy = await MainActor.run { EngineActivity.shared.isBusy }
            if !busy { try await Task.sleep(for: .milliseconds(5)) }
        }
        XCTAssertTrue(busy, "the run never reached the engine")
        let state = await MainActor.run { () -> EngineActivity.State in EngineActivity.shared.discard(); return EngineActivity.shared.state }
        guard case .finishingDiscarded(let op, _, _) = state else { return XCTFail("not shown as finishing: \(state)") }
        XCTAssertEqual(op, "recourse.panel1")

        let duplicate = await engine.run("recourse.panel1", argsJSON: #"{"seeds":6}"#)
        XCTAssertFalse(duplicate.ok)
        XCTAssertEqual(duplicate.error, "engine_busy")
        let other = await engine.run("schedules")
        XCTAssertEqual(other.error, "engine_busy", "another module must not start either")

        let finished = await abandoned.value   // the computation ran to its end
        XCTAssertTrue(finished.ok)
        let after = await MainActor.run { EngineActivity.shared.state }
        XCTAssertEqual(after, .idle, "engine is free only after the computation returned")
        let next = await engine.run("schedules")
        XCTAssertTrue(next.ok)
    }
}
