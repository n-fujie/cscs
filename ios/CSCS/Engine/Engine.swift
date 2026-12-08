import Foundation
import JavaScriptCore

/// One response of the bundled research engine (`CSCSEngine.js`, built from access/src/lib by ios/Engine/build.mjs).
struct EngineResponse: Sendable {
    let ok: Bool
    let op: String
    let kind: String?
    let source: String?
    let engine: String?
    let error: String?
    /// The `result` member, re-serialised with sorted keys so that its SHA-256 is stable.
    let resultJSON: Data?
    let elapsed: TimeInterval
}

/// Runs the engine on one serial background queue. JavaScriptCore on iOS has no JIT for apps, so heavy
/// simulations are slower than on the web build; the presets keep seeds small and every call is off the main thread.
final class Engine: @unchecked Sendable {
    static let shared = Engine()

    private let queue = DispatchQueue(label: "cscs.engine", qos: .userInitiated)
    private var context: JSContext?
    private var runFunction: JSValue?
    private var loadError: String?

    private let scriptURL: URL?
    init(scriptURL: URL? = CSCSResources.url("CSCSEngine", "js")) {
        self.scriptURL = scriptURL
    }

    /// Must be called on `queue`.
    private func loadIfNeeded() -> JSValue? {
        if let runFunction { return runFunction }
        if loadError != nil { return nil }
        guard let url = scriptURL, let source = try? String(contentsOf: url, encoding: .utf8) else {
            loadError = "engine_bundle_missing"; return nil
        }
        guard let ctx = JSContext(virtualMachine: JSVirtualMachine()) else { loadError = "engine_context_failed"; return nil }
        var thrown: String?
        ctx.exceptionHandler = { _, e in thrown = e?.toString() }
        ctx.evaluateScript(source, withSourceURL: url)
        let fn = ctx.objectForKeyedSubscript("CSCSEngine")?.objectForKeyedSubscript("run")
        guard thrown == nil, let fn, !fn.isUndefined else { loadError = thrown ?? "engine_entry_missing"; return nil }
        context = ctx
        runFunction = fn
        return fn
    }

    func run(_ op: String, argsJSON: String = "{}") async -> EngineResponse {
        await withCheckedContinuation { cont in
            queue.async { cont.resume(returning: self.runOnQueue(op, argsJSON: argsJSON)) }
        }
    }

    private func runOnQueue(_ op: String, argsJSON: String) -> EngineResponse {
        let start = Date()
        func fail(_ e: String) -> EngineResponse {
            EngineResponse(ok: false, op: op, kind: nil, source: nil, engine: nil, error: e, resultJSON: nil, elapsed: Date().timeIntervalSince(start))
        }
        guard let fn = loadIfNeeded() else { return fail(loadError ?? "engine_unavailable") }
        guard let text = fn.call(withArguments: [op, argsJSON])?.toString(),
              let data = text.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return fail("engine_bad_response")
        }
        let ok = obj["ok"] as? Bool ?? false
        var resultData: Data?
        if ok, let r = obj["result"] {
            resultData = try? JSONSerialization.data(withJSONObject: r, options: [.sortedKeys, .fragmentsAllowed])
        }
        return EngineResponse(ok: ok, op: op, kind: obj["kind"] as? String, source: obj["source"] as? String,
                              engine: obj["engine"] as? String, error: obj["error"] as? String,
                              resultJSON: resultData, elapsed: Date().timeIntervalSince(start))
    }
}
