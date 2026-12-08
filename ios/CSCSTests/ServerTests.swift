import XCTest
#if SWIFT_PACKAGE
@testable import CSCSCore
#else
@testable import CSCS
#endif

/// Stubbed network: offline, connection cut, degraded server, session expiry. No real server is contacted.
final class StubProtocol: URLProtocol {
    nonisolated(unsafe) static var handler: ((URLRequest) throws -> (Int, [String: String], Data))?
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        do {
            let (code, headers, data) = try Self.handler!(request)
            let resp = HTTPURLResponse(url: request.url!, statusCode: code, httpVersion: "HTTP/1.1", headerFields: headers)!
            client?.urlProtocol(self, didReceive: resp, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: data)
            client?.urlProtocolDidFinishLoading(self)
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }
    override func stopLoading() {}
}

@MainActor
final class ServerTests: XCTestCase {
    var model: ServerModel!
    let defaults = UserDefaults(suiteName: "cscs.tests")!

    override func setUp() async throws {
        defaults.removePersistentDomain(forName: "cscs.tests")
        Keychain.deleteAll()
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubProtocol.self]
        model = ServerModel(defaults: defaults)
        model.urlSession = URLSession(configuration: cfg)
    }

    override func tearDown() async throws { Keychain.deleteAll(); StubProtocol.handler = nil }

    private func json(_ o: Any) -> Data { try! JSONSerialization.data(withJSONObject: o) }

    func testAddressRules() {
        XCTAssertNotNil(ServerClient.validate("https://example.org/path?x=1"))
        XCTAssertEqual(ServerClient.validate("https://example.org/path?x=1")?.absoluteString, "https://example.org")
        XCTAssertNil(ServerClient.validate("http://example.org"), "plain http to a public host is refused")
        XCTAssertNotNil(ServerClient.validate("http://192.168.1.20:3000"))
        XCTAssertNotNil(ServerClient.validate("http://localhost:3000"))
        XCTAssertNotNil(ServerClient.validate("http://my-mac.local:3000"))
        XCTAssertNil(ServerClient.validate("ftp://192.168.1.2"))
        XCTAssertNil(ServerClient.validate("not a url"))
    }

    func testNothingConfiguredMeansNotConfigured() async {
        await model.refresh()
        XCTAssertEqual(model.state, .notConfigured)
        XCTAssertEqual(model.session, .signedOut)
    }

    func testOfflineIsShownAsUnreachable() async {
        StubProtocol.handler = { _ in throw URLError(.notConnectedToInternet) }
        XCTAssertTrue(model.setURL("http://192.168.1.20:3000"))
        await model.refresh()
        XCTAssertEqual(model.state, .unreachable("offline"))
    }

    func testConnectionCutAfterSuccess() async {
        StubProtocol.handler = { _ in (200, [:], self.json(["status": "ok", "db": "ok", "ai": "off", "mode": "demo"])) }
        _ = model.setURL("https://research.example")
        await model.refresh()
        guard case .reachable(let h) = model.state else { return XCTFail("\(model.state)") }
        XCTAssertEqual(h.mode, "demo"); XCTAssertEqual(h.ai, "off")
        StubProtocol.handler = { _ in throw URLError(.networkConnectionLost) }
        await model.refresh()
        guard case .unreachable = model.state else { return XCTFail("a lost connection must not keep showing reachable") }
    }

    func testDegradedServerIsNotShownAsHealthy() async {
        StubProtocol.handler = { _ in (503, [:], self.json(["status": "degraded", "db": "error", "ai": "off", "mode": "demo"])) }
        _ = model.setURL("https://research.example")
        await model.refresh()
        guard case .reachable(let h) = model.state else { return XCTFail() }
        XCTAssertEqual(h.status, "degraded"); XCTAssertEqual(h.db, "error")
    }

    func testNonJSONAnswerIsAnError() async {
        StubProtocol.handler = { _ in (404, [:], Data("<html>".utf8)) }
        _ = model.setURL("https://research.example")
        await model.refresh()
        XCTAssertEqual(model.state, .error(404))
    }

    func testSignInKeepsOnlyTheTokenAndExpiryClearsIt() async throws {
        let base = "https://research.example"
        StubProtocol.handler = { req in
            switch req.url!.path {
            case "/api/v1/auth/login":
                return (200, ["Set-Cookie": "cscs_session=tok123; Path=/; HttpOnly"], self.json(["user": ["displayName": "R", "role": "member", "orgName": "Lab"]]))
            case "/api/v1/health":
                return (200, [:], self.json(["status": "ok", "db": "ok", "ai": "off", "mode": "demo"]))
            case "/api/v1/auth/me":
                XCTAssertEqual(req.value(forHTTPHeaderField: "Cookie"), "cscs_session=tok123")
                return (401, [:], self.json(["error": "unauthorized"]))
            default: return (404, [:], Data())
            }
        }
        _ = model.setURL(base)
        try await model.signIn(email: "r@example.org", password: "pw")
        XCTAssertEqual(model.session, .signedIn(displayName: "R", role: "member", org: "Lab"))
        XCTAssertEqual(Keychain.load(account: base), "tok123")
        XCTAssertNil(defaults.string(forKey: "password"))
        await model.refresh()   // the server now answers 401: the session expired
        XCTAssertEqual(model.session, .expired)
        XCTAssertNil(Keychain.load(account: base), "an expired token is removed")
    }

    func testRejectedPasswordIsReported() async {
        StubProtocol.handler = { _ in (401, [:], self.json(["error": "invalid"])) }
        _ = model.setURL("https://research.example")
        do { try await model.signIn(email: "a@b.c", password: "x"); XCTFail() }
        catch { XCTAssertEqual((error as? ServerClient.LoginError)?.status, 401) }
        XCTAssertNil(Keychain.load(account: "https://research.example"))
    }

    func testSessionNotClaimedWhileUnreachable() async {
        Keychain.save("tok", account: "https://research.example")
        StubProtocol.handler = { _ in throw URLError(.timedOut) }
        _ = model.setURL("https://research.example")
        await model.refresh()
        guard case .unknown = model.session else { return XCTFail("\(model.session)") }
    }

    func testForgettingTheServerRemovesItsToken() {
        _ = model.setURL("https://research.example")
        Keychain.save("tok", account: "https://research.example")
        model.clear()
        XCTAssertNil(model.url)
        XCTAssertNil(Keychain.load(account: "https://research.example"))
    }
}
