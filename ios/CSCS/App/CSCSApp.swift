import SwiftUI
import SwiftData

/// CSCS for iPhone and iPad. Local-first: the research engine, records and simulations work without any
/// server, account or AI model. A research server is optional and its state is shown as observed, never assumed.
@main
struct CSCSApp: App {
    @StateObject private var lock = AppLock()
    @StateObject private var server = ServerModel()
    @Environment(\.scenePhase) private var scenePhase
    let container: ModelContainer

    init() {
        // UI tests start from an empty store; never used outside tests.
        if ProcessInfo.processInfo.arguments.contains("-resetData") {
            try? FileManager.default.removeItem(at: FileStore.supportDirectory)
            UserDefaults.standard.removeObject(forKey: "serverURL")
            UserDefaults.standard.removeObject(forKey: "lockEnabled")
            Keychain.deleteAll()
        }
        container = RecordStore.makeContainer(inMemory: ProcessInfo.processInfo.arguments.contains("-uiTestingInMemory"))
    }

    var body: some Scene {
        WindowGroup {
            ZStack {
                RootView()
                    .environmentObject(server)
                    .environmentObject(lock)
                    .disabled(lock.isLocked)
                    .accessibilityHidden(lock.isLocked)
                if lock.isLocked { LockView().environmentObject(lock) }
            }
            .onChange(of: scenePhase) { _, phase in
                lock.scenePhaseChanged(phase)
                if phase == .active { Task { await server.refreshIfConfigured() } }
            }
        }
        .modelContainer(container)
    }
}

struct RootView: View {
    @State private var tab = 0

    var body: some View {
        TabView(selection: $tab) {
            ResearchView()
                .tabItem { Label("Research", systemImage: "function") }.tag(0)
            RecordsView()
                .tabItem { Label("Records", systemImage: "doc.text.magnifyingglass") }.tag(1)
            ConnectionView()
                .tabItem { Label("Connection", systemImage: "network") }.tag(2)
            SettingsView()
                .tabItem { Label("Settings", systemImage: "gearshape") }.tag(3)
        }
        #if DEBUG
        .onAppear { if Shot.name != nil { tab = Shot.tab } }
        #endif
    }
}

/// Shown on every result: a research simulation is never an institutional decision.
struct ResearchBanner: View {
    var body: some View {
        Label {
            Text("Research simulation. Not an institutional decision, and never a decision about a person.")
                .font(.footnote)
        } icon: {
            Image(systemName: "flask")
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.yellow.opacity(0.18), in: RoundedRectangle(cornerRadius: 8))
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("researchBanner")
    }
}
