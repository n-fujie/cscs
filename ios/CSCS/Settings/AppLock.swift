import SwiftUI
import LocalAuthentication

/// Optional lock for local records: Face ID / Touch ID with the device passcode as fallback.
/// The lock engages when the app returns from the background; nothing is sent anywhere.
@MainActor
final class AppLock: ObservableObject {
    @AppStorage("lockEnabled") var enabled = false { didSet { objectWillChange.send() } }
    @Published private(set) var isLocked = false
    @Published var lastError: String?
    private var backgroundedAt: Date?

    init() {
        if UserDefaults.standard.bool(forKey: "lockEnabled") { isLocked = true }
    }

    var biometryName: String {
        let c = LAContext()
        _ = c.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        switch c.biometryType {
        case .faceID: return "Face ID"
        case .touchID: return "Touch ID"
        case .opticID: return "Optic ID"
        default: return String(localized: "Device passcode")
        }
    }

    var available: Bool { LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) }

    func scenePhaseChanged(_ phase: ScenePhase) {
        switch phase {
        case .background: backgroundedAt = .now; if enabled { isLocked = true }
        case .active: if isLocked { Task { await unlock() } }
        default: break
        }
    }

    func unlock() async {
        let c = LAContext()
        var err: NSError?
        guard c.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else {
            // No passcode set on the device: the lock cannot protect anything, so it is turned off and said so.
            lastError = String(localized: "This device has no passcode, so the app lock was turned off.")
            enabled = false
            isLocked = false
            return
        }
        do {
            if try await c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: String(localized: "Unlock your local research records")) {
                isLocked = false
                lastError = nil
            }
        } catch {
            lastError = error.localizedDescription
        }
    }

    /// Turning the lock on requires one successful authentication first.
    func setEnabled(_ on: Bool) async {
        if !on { enabled = false; return }
        let c = LAContext()
        do {
            if try await c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: String(localized: "Turn on the app lock")) { enabled = true }
        } catch {
            lastError = error.localizedDescription
        }
    }
}

struct LockView: View {
    @EnvironmentObject private var lock: AppLock

    var body: some View {
        VStack(spacing: 20) {
            Image("Mark").resizable().scaledToFit().frame(width: 96, height: 96).accessibilityHidden(true)
            Text("CSCS is locked").font(.title2.bold())
            Button {
                Task { await lock.unlock() }
            } label: {
                Label("Unlock with \(lock.biometryName)", systemImage: "lock.open")
            }
            .buttonStyle(.borderedProminent)
            .accessibilityIdentifier("unlock")
            if let e = lock.lastError { Text(e).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center) }
        }
        .padding()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.background)
    }
}
