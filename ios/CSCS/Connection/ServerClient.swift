import Foundation
import Combine
import Security

/// The optional research server (a self-hosted CSCS web build). There is no public production server:
/// the app never assumes one and shows only what it observed at the time of the last check.
enum ServerState: Equatable {
    case notConfigured
    case checking
    case unreachable(String)
    case reachable(Health)
    case error(Int)

    struct Health: Equatable {
        let status: String      // ok | degraded
        let db: String
        let ai: String          // configured | off
        let mode: String
        let checkedAt: Date
    }
}

enum SessionState: Equatable {
    case signedOut
    case signedIn(displayName: String, role: String, org: String?)
    case expired
    case unknown(String)
}

struct ServerClient {
    let base: URL
    var session: URLSession = ServerClient.privateSession
    var timeout: TimeInterval = 8

    /// No disk cache, no cookie jar, no stored credentials: server responses (which can include the signed-in
    /// name and organisation) stay in memory only and leave nothing behind after the app ends or "Delete all".
    /// The only thing kept is the session token, in the Keychain.
    static let privateSession: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.urlCache = nil
        c.httpCookieStorage = nil
        c.httpShouldSetCookies = false
        c.urlCredentialStorage = nil
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1"
        // Sent instead of the system default (which names the OS and network-library versions); the server shows it in its device list.
        c.httpAdditionalHeaders = ["User-Agent": "CSCS-iOS/\(v)"]
        return URLSession(configuration: c)
    }()

    /// Accepts http only for local addresses (a Mac on the same network or the simulator's host); https otherwise.
    static func validate(_ text: String) -> URL? {
        guard var c = URLComponents(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
              let scheme = c.scheme?.lowercased(), let host = c.host, !host.isEmpty else { return nil }
        if scheme == "http" && !isLocal(host) { return nil }
        guard scheme == "https" || scheme == "http" else { return nil }
        c.path = ""; c.query = nil; c.fragment = nil
        return c.url
    }

    static func isLocal(_ host: String) -> Bool {
        let h = host.lowercased()
        if h == "localhost" || h == "127.0.0.1" || h == "::1" || h.hasSuffix(".local") { return true }
        let p = h.split(separator: ".").compactMap { Int($0) }
        guard p.count == 4 else { return false }
        return p[0] == 10 || (p[0] == 192 && p[1] == 168) || (p[0] == 172 && (16...31).contains(p[1]))
    }

    private func request(_ path: String, method: String = "GET", body: Data? = nil, cookie: String? = nil) -> URLRequest {
        var r = URLRequest(url: base.appendingPathComponent(path), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        r.httpMethod = method
        r.httpBody = body
        r.httpShouldHandleCookies = false
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        if body != nil { r.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        if let cookie { r.setValue("cscs_session=\(cookie)", forHTTPHeaderField: "Cookie") }
        return r
    }

    func health() async -> ServerState {
        do {
            let (data, resp) = try await session.data(for: request("api/v1/health"))
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            guard let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return .error(code) }
            guard code == 200 || code == 503 else { return .error(code) }
            return .reachable(.init(status: o["status"] as? String ?? "unknown", db: o["db"] as? String ?? "unknown",
                                    ai: o["ai"] as? String ?? "unknown", mode: o["mode"] as? String ?? "unknown", checkedAt: .now))
        } catch {
            return .unreachable((error as? URLError)?.code == .notConnectedToInternet ? "offline" : error.localizedDescription)
        }
    }

    /// Signs in with an existing account of that server; returns the session token from Set-Cookie.
    func login(email: String, password: String) async throws -> (token: String, state: SessionState) {
        let body = try JSONSerialization.data(withJSONObject: ["email": email, "password": password])
        let (data, resp) = try await session.data(for: request("api/v1/auth/login", method: "POST", body: body))
        guard let http = resp as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        guard http.statusCode == 200 else {
            let reason = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
            throw LoginError(status: http.statusCode, reason: reason)
        }
        let fields = http.allHeaderFields.reduce(into: [String: String]()) { $0["\($1.key)"] = "\($1.value)" }
        let cookies = HTTPCookie.cookies(withResponseHeaderFields: fields, for: base)
        guard let token = cookies.first(where: { $0.name == "cscs_session" })?.value else { throw URLError(.userAuthenticationRequired) }
        return (token, Self.user(data))
    }

    func me(token: String) async -> SessionState {
        do {
            let (data, resp) = try await session.data(for: request("api/v1/auth/me", cookie: token))
            switch (resp as? HTTPURLResponse)?.statusCode ?? 0 {
            case 200: return Self.user(data)
            case 401, 403: return .expired
            case let c: return .unknown("HTTP \(c)")
            }
        } catch {
            return .unknown(error.localizedDescription)
        }
    }

    func logout(token: String) async {
        _ = try? await session.data(for: request("api/v1/auth/logout", method: "POST", body: Data("{}".utf8), cookie: token))
    }

    private static func user(_ data: Data) -> SessionState {
        guard let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let u = o["user"] as? [String: Any] else { return .unknown("bad_response") }
        return .signedIn(displayName: u["displayName"] as? String ?? "", role: u["role"] as? String ?? "", org: u["orgName"] as? String)
    }

    struct LoginError: LocalizedError {
        let status: Int
        let reason: String?
        var errorDescription: String? {
            switch status {
            case 401: return String(localized: "The email or password was not accepted.")
            case 423: return String(localized: "The account is temporarily locked after failed attempts.")
            case 429: return String(localized: "Too many attempts. Try again later.")
            default: return "HTTP \(status)" + (reason.map { " (\($0))" } ?? "")
            }
        }
    }
}

/// The session token is kept only in the Keychain (this device, after first unlock); the password is never stored.
enum Keychain {
    static let service = "com.platodesignlab.cscs.session"

    static func save(_ token: String, account: String) {
        delete(account: account)
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                kSecAttrAccount as String: account, kSecValueData as String: Data(token.utf8),
                                kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        SecItemAdd(q as CFDictionary, nil)
    }

    static func load(account: String) -> String? {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                kSecAttrAccount as String: account, kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    static func delete(account: String) {
        SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account] as CFDictionary)
    }

    static func deleteAll() {
        SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service] as CFDictionary)
    }
}

@MainActor
final class ServerModel: ObservableObject {
    @Published private(set) var url: URL?
    @Published private(set) var state: ServerState = .notConfigured
    @Published private(set) var session: SessionState = .signedOut
    var urlSession: URLSession = ServerClient.privateSession

    private let defaults: UserDefaults
    private static let key = "serverURL"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        url = defaults.string(forKey: Self.key).flatMap(ServerClient.validate)
        if let url, Keychain.load(account: url.absoluteString) != nil { session = .unknown(String(localized: "Not checked yet")) }
    }

    private var client: ServerClient? { url.map { ServerClient(base: $0, session: urlSession) } }

    func setURL(_ text: String) -> Bool {
        if text.trimmingCharacters(in: .whitespaces).isEmpty { clear(); return true }
        guard let u = ServerClient.validate(text) else { return false }
        if u != url, let old = url { Keychain.delete(account: old.absoluteString); session = .signedOut }
        url = u
        defaults.set(u.absoluteString, forKey: Self.key)
        state = .notConfigured
        return true
    }

    func clear() {
        if let url { Keychain.delete(account: url.absoluteString) }
        url = nil
        defaults.removeObject(forKey: Self.key)
        state = .notConfigured
        session = .signedOut
    }

    func refresh() async {
        guard let client else { state = .notConfigured; return }
        state = .checking
        state = await client.health()
        if let token = Keychain.load(account: client.base.absoluteString) {
            if case .reachable = state {
                let s = await client.me(token: token)
                session = s
                if s == .expired { Keychain.delete(account: client.base.absoluteString) }
            } else {
                session = .unknown(String(localized: "Server not reachable; session not checked"))
            }
        }
    }

    func refreshIfConfigured() async { if url != nil { await refresh() } }

    func signIn(email: String, password: String) async throws {
        guard let client else { return }
        let r = try await client.login(email: email, password: password)
        Keychain.save(r.token, account: client.base.absoluteString)
        session = r.state
    }

    func signOut() async {
        guard let client else { return }
        if let t = Keychain.load(account: client.base.absoluteString) { await client.logout(token: t) }
        Keychain.delete(account: client.base.absoluteString)
        session = .signedOut
    }
}
