import XCTest
#if SWIFT_PACKAGE
@testable import CSCSCore
#else
@testable import CSCS
#endif

/// Time and memory of the heavy simulations. Meant for a physical iPhone or iPad (no JIT for apps there):
///   xcodebuild test -project CSCS.xcodeproj -scheme CSCS -destination 'platform=iOS,name=<device>' \
///     -only-testing:CSCSTests/DevicePerformanceTests
/// Each line is printed as `PERF op seconds footprintMB thermal-state`; copy them into access/docs/TEST_RESULTS.md (iOS section).
/// The limits below are generous ceilings that fail only on a pathological run, not targets.
final class DevicePerformanceTests: XCTestCase {
    let engine = Engine.shared

    private func measureRun(_ op: String, _ args: String, ceiling: TimeInterval) async {
        let before = Engine.footprintBytes()
        let r = await engine.run(op, argsJSON: args)
        let after = Engine.footprintBytes()
        XCTAssertTrue(r.ok, "\(op): \(r.error ?? "")")
        XCTAssertLessThan(r.elapsed, ceiling, op)
        XCTAssertLessThan(after, 1_000 * 1_048_576, "\(op): footprint above 1 GB")
        #if targetEnvironment(simulator)
        let where_ = "simulator"
        #elseif os(iOS)
        let where_ = "device"
        #else
        let where_ = "macOS host"
        #endif
        print(String(format: "PERF %@ %@ %.2f s footprint %.0f MB (before %.0f MB) thermal %@ on %@", op, args, r.elapsed,
                     Double(after) / 1_048_576, Double(before) / 1_048_576, Self.thermal, where_))
    }

    func testPresetsOfHeavyModules() async {
        for m in Catalogue.shared.modules where m.heavy {
            await measureRun(m.op, m.args.prettyText.replacingOccurrences(of: "\n", with: ""), ceiling: 120)
        }
    }

    func testLargestBoundedRuns() async throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["CSCS_PERF_FULL"] == "1" || isDevice,
                          "largest runs only on a device or with CSCS_PERF_FULL=1")
        await measureRun("rcs.simulate", #"{"config":{"seeds":[1,2,3,4,5,6,7,8,9,10,11,12],"researchers":400,"periods":36}}"#, ceiling: 900)
        await measureRun("recourse.panel2", #"{"seeds":8,"profiles":["ideal","immediate_release","delayed_release","political_friction","contract_friction","joint_stress","joint_replenishment","sponsor_exit"]}"#, ceiling: 900)
        await measureRun("recourse.panel1", #"{"seeds":16}"#, ceiling: 300)
        await measureRun("integration.compare", #"{"seeds":16}"#, ceiling: 300)
    }

    /// iOS's own thermal state after each run (nominal / fair / serious / critical): the heat reading for the checklist.
    private static var thermal: String {
        switch ProcessInfo.processInfo.thermalState {
        case .nominal: return "nominal"
        case .fair: return "fair"
        case .serious: return "serious"
        case .critical: return "critical"
        @unknown default: return "unknown"
        }
    }

    private var isDevice: Bool {
        #if os(iOS) && !targetEnvironment(simulator)
        return true
        #else
        return false
        #endif
    }
}
