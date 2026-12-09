import XCTest
#if SWIFT_PACKAGE
@testable import CSCSCore
#else
@testable import CSCS
#endif

/// The bundled engine, run exactly as the app runs it (JavaScriptCore, no network).
final class EngineTests: XCTestCase {
    let engine = Engine.shared

    func testEveryCatalogueModuleRunsOffline() async throws {
        let c = Catalogue.shared
        XCTAssertEqual(c.groups.count, 10)
        XCTAssertGreaterThanOrEqual(c.modules.count, 25)
        for m in c.modules {
            let r = await engine.run(m.op, argsJSON: m.args.prettyText)
            XCTAssertTrue(r.ok, "\(m.op): \(r.error ?? "")")
            XCTAssertNotNil(r.resultJSON, m.op)
            XCTAssertTrue(["research_simulation", "reference", "check"].contains(r.kind ?? ""), m.op)
        }
    }

    func testEveryEngineOpIsInTheCatalogue() async throws {
        let r = await engine.run("meta")
        let o = try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap(r.resultJSON)) as? [String: Any])
        let ops = Set((o["ops"] as? [String] ?? []).filter { $0 != "meta" })
        XCTAssertEqual(ops, Set(Catalogue.shared.modules.map(\.op)))
        let prohibited = o["prohibited"] as? [String] ?? []
        for p in ["single person credit score", "ranking of people", "crime prediction", "automatic exclusion", "automatic punishment"] {
            XCTAssertTrue(prohibited.contains(p), p)
        }
        // Exemptions from the person-decision guard are named, with a reason, and limited to two aggregate fields.
        let ex = o["aggregateExemptions"] as? [[String: String]] ?? []
        XCTAssertEqual(Set(ex.map { "\($0["op"]!).\($0["field"]!)" }), ["wdt.compute.terminate", "integration.compare.workerDiscards"])
    }

    /// No result exposes a field that scores, ranks or decides about a person (independent of the engine's own guard).
    func testNoPersonDecisionFieldsInAnyResult() async throws {
        let personKey = try NSRegularExpression(pattern: "^(person|people|worker|employee|employ|hire|fire|dismiss|exclude|blacklist|score|rank|credit_score|eligib|crime|criminal|suspect|punish)", options: [.caseInsensitive])
        let allowed: Set<String> = ["terminate", "workerDiscards"]
        func walk(_ x: Any, _ path: String, _ op: String) {
            if let d = x as? [String: Any] {
                for (k, v) in d {
                    if !allowed.contains(k) {
                        XCTAssertNil(personKey.firstMatch(in: k, range: NSRange(k.startIndex..., in: k)), "\(op): \(path).\(k)")
                    }
                    walk(v, path + "." + k, op)
                }
            } else if let a = x as? [Any] { a.forEach { walk($0, path, op) } }
        }
        for m in Catalogue.shared.modules {
            let r = await engine.run(m.op, argsJSON: m.args.prettyText)
            walk(try JSONSerialization.jsonObject(with: XCTUnwrap(r.resultJSON), options: .fragmentsAllowed), "result", m.op)
        }
    }

    func testDeterministicResultsHaveStableHashes() async throws {
        for op in ["recourse.panel1", "wdt.studyOne", "rsrs.compare"] {
            let m = try XCTUnwrap(Catalogue.shared.modules.first { $0.op == op })
            let a = await engine.run(op, argsJSON: m.args.prettyText)
            let b = await engine.run(op, argsJSON: m.args.prettyText)
            XCTAssertEqual(FileStore.sha256(try XCTUnwrap(a.resultJSON)), FileStore.sha256(try XCTUnwrap(b.resultJSON)), op)
        }
    }

    func testWdtStudyOneMatchesThePrintedTable() async throws {
        let r = await engine.run("wdt.studyOne")
        let o = try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap(r.resultJSON)) as? [String: Any])
        XCTAssertEqual(o["result"] as? NSDictionary, o["printed"] as? NSDictionary)
    }

    func testErrorsAreReportedNotThrown() async {
        let unknown = await engine.run("person.score")
        XCTAssertFalse(unknown.ok); XCTAssertEqual(unknown.error, "unknown_op")
        let bad = await engine.run("constitution.expiry", argsJSON: "{}")
        XCTAssertFalse(bad.ok); XCTAssertTrue(bad.error?.hasPrefix("invalid_input: expiry_state_incomplete") ?? false, bad.error ?? "")
        let malformed = await engine.run("rsrs.compare", argsJSON: "{not json")
        XCTAssertFalse(malformed.ok)
    }

    func testMissingBundleFailsClosed() async {
        let e = Engine(scriptURL: URL(fileURLWithPath: "/nonexistent/CSCSEngine.js"))
        let r = await e.run("meta")
        XCTAssertFalse(r.ok); XCTAssertEqual(r.error, "engine_bundle_missing")
    }
}
