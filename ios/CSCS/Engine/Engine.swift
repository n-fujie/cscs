import Foundation
import JavaScriptCore
import Combine

/// What the engine queue is doing, as the UI must show it. JavaScriptCore has no public way to interrupt a running
/// script, so a stopped run keeps the engine busy until its bounded computation ends: that state is
/// `finishingDiscarded`, never "stopped". Only one run may be on the engine at a time; `Engine.run` refuses
/// (`engine_busy`) while the state is not `idle`, so a discarded computation and a new one never queue up.
@MainActor
final class EngineActivity: ObservableObject {
    static let shared = EngineActivity()

    enum State: Equatable {
        case idle
        case running(op: String, since: Date)
        case finishingDiscarded(op: String, since: Date, stoppedAt: Date)
    }

    @Published private(set) var state: State = .idle
    var isBusy: Bool { state != .idle }

    /// Called by `Engine.run` only. Returns false when the engine is already in use.
    fileprivate func begin(_ op: String) -> Bool {
        guard state == .idle else { return false }
        state = .running(op: op, since: Date())
        return true
    }

    /// The caller no longer wants the result; the computation itself continues until it ends.
    func discard() {
        if case let .running(op, since) = state { state = .finishingDiscarded(op: op, since: since, stoppedAt: Date()) }
    }

    /// Called by `Engine.run` only, after the queue has returned: the engine is free again.
    fileprivate func end() { state = .idle }
}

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
    private var canonicalFunction: JSValue?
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
        canonicalFunction = ctx.objectForKeyedSubscript("CSCSEngine")?.objectForKeyedSubscript("canonical")
        return fn
    }

    /// Runs one operation. Refused with `engine_busy` while another run, or a stopped run that is still
    /// computing, holds the engine (see `EngineActivity`).
    func run(_ op: String, argsJSON: String = "{}") async -> EngineResponse {
        let admitted = await MainActor.run { EngineActivity.shared.begin(op) }
        guard admitted else {
            return EngineResponse(ok: false, op: op, kind: nil, source: nil, engine: nil, error: "engine_busy", resultJSON: nil, elapsed: 0)
        }
        let r = await withCheckedContinuation { cont in
            queue.async { cont.resume(returning: self.runOnQueue(op, argsJSON: argsJSON)) }
        }
        await MainActor.run { EngineActivity.shared.end() }
        return r
    }

    /// The engine's canonical text of a run (keys sorted at every level, numbers as JavaScriptCore prints them).
    /// The tests compare its SHA-256 with the same text produced by Node (V8): ios/Engine/stress.mjs --fixture.
    func canonical(_ op: String, argsJSON: String = "{}") async -> String? {
        await withCheckedContinuation { cont in
            queue.async {
                guard self.loadIfNeeded() != nil, let f = self.canonicalFunction else { return cont.resume(returning: nil) }
                cont.resume(returning: f.call(withArguments: [op, argsJSON])?.toString())
            }
        }
    }

    /// Physical memory footprint of this process in bytes (what iOS uses to decide whether to end an app).
    static func footprintBytes() -> UInt64 {
        var info = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        let kr = withUnsafeMutablePointer(to: &info) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) }
        }
        return kr == KERN_SUCCESS ? info.phys_footprint : 0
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
