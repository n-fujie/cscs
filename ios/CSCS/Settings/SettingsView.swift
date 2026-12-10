import SwiftUI
import SwiftData

struct SettingsView: View {
    @EnvironmentObject private var lock: AppLock
    @EnvironmentObject private var server: ServerModel
    @Environment(\.modelContext) private var context
    @State private var confirmDelete = false
    @State private var deleted = false
    @State private var engineInfo: String = "…"
    @State private var engineChecked = false
    @State private var checking = false
    @ObservedObject private var activity = EngineActivity.shared
    @State private var prohibited: [String] = []

    private var version: String {
        let v = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "?"
        let b = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "?"
        return "\(v) (\(b))"
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Toggle(isOn: Binding(get: { lock.enabled }, set: { on in Task { await lock.setEnabled(on) } })) {
                        Label("Lock with \(lock.biometryName)", systemImage: "faceid")
                    }
                    .disabled(!lock.available && !lock.enabled)
                    .accessibilityIdentifier("lockToggle")
                    if !lock.available {
                        Text("Set a device passcode to use the app lock.").font(.caption).foregroundStyle(.secondary)
                    }
                    if let e = lock.lastError { Text(e).font(.caption).foregroundStyle(.secondary) }
                } header: {
                    Text("Privacy")
                } footer: {
                    Text("The app collects no data. Records stay on this device. Language follows the system setting (English or Japanese).")
                }

                Section("What this app never does") {
                    ForEach(neverItems, id: \.self) { Label($0, systemImage: "nosign") }
                    Text("Research simulations are kept apart from real institutional decisions. RDT and CDT readings are never turned into exclusion or employment decisions.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                .accessibilityIdentifier("neverSection")

                Section("Not offered (legal stop)") {
                    Text("Financial guarantees, payments, lending, real-estate brokerage, legal services, employment or credit screening and individual criminal-risk judgements are not offered and cannot be switched on in the app.")
                        .font(.footnote)
                }

                Section("About") {
                    LabeledContent("App", value: "CSCS")
                    LabeledContent("Version", value: version)
                    LabeledContent("Author", value: "Naoto Fujie")
                    LabeledContent("Research institute", value: "P/A Institute")
                    LabeledContent("Research engine", value: engineInfo)
                    Text("CSCS — Credit Score Communism System. Research app for the seven-book monograph and Recourse After Approval. The name refers to the theory under study; the app computes no credit score for anyone.")
                        .font(.footnote).foregroundStyle(.secondary)
                    NavigationLink("Privacy policy") { PolicyView(title: String(localized: "Privacy policy"), resource: "privacy") }
                    NavigationLink("Terms of use") { PolicyView(title: String(localized: "Terms of use"), resource: "terms") }
                }

                Section {
                    Button("Delete all data on this device", role: .destructive) { confirmDelete = true }
                        .accessibilityIdentifier("deleteAll")
                    if deleted { Text("All records, files, the server address and the session were deleted.").font(.caption).accessibilityIdentifier("deletedNotice") }
                } footer: {
                    Text("Deletes every record, imported file and saved result, the server address and any session token. It cannot be undone.")
                }
            }
            .navigationTitle("Settings")
            .confirmationDialog("Delete all data?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete everything", role: .destructive) {
                    try? RecordStore.deleteAll(in: context)
                    Keychain.deleteAll()
                    URLCache.shared.removeAllCachedResponses()   // nothing should be there (the server session keeps no cache); cleared anyway
                    server.clear()
                    deleted = true
                }
                .accessibilityIdentifier("confirmDeleteAll")
            } message: {
                Text("Every record, file and saved result on this device will be removed. This cannot be undone.")
            }
            .task { await checkEngine() }
            .onChange(of: activity.isBusy) { _, busy in
                if !busy, !engineChecked { Task { await checkEngine() } }
            }
        }
    }

    /// Asks the engine for its identity once it is free (a stopped computation may still be finishing).
    private func checkEngine() async {
        guard !engineChecked, !checking else { return }
        guard !activity.isBusy else { engineInfo = String(localized: "Busy: a computation is finishing"); return }
        checking = true
        defer { checking = false }
        let r = await Engine.shared.run("meta")
        if r.error == "engine_busy" { engineInfo = String(localized: "Busy: a computation is finishing"); return }
        engineChecked = true
        if r.ok, let d = r.resultJSON, let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            engineInfo = o["engine"] as? String ?? "?"
            prohibited = o["prohibited"] as? [String] ?? []
        } else {
            engineInfo = String(localized: "Unavailable") + " (\(r.error ?? "?"))"
        }
    }

    private var neverItems: [String] {
        [String(localized: "No credit score for a person"), String(localized: "No ranking of people"),
         String(localized: "No crime prediction"), String(localized: "No automatic exclusion"),
         String(localized: "No automatic punishment"), String(localized: "No surveillance of people")]
    }
}

struct PolicyView: View {
    let title: String
    let resource: String

    var body: some View {
        ScrollView {
            Text(load()).padding().frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled)
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
    }

    private func load() -> String {
        let lang = Locale.preferredLanguages.first?.hasPrefix("ja") == true ? "ja" : "en"
        guard let url = Bundle.main.url(forResource: "\(resource).\(lang)", withExtension: "txt"),
              let s = try? String(contentsOf: url, encoding: .utf8) else { return "—" }
        return s
    }
}
