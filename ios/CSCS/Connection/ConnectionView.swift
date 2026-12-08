import SwiftUI

struct ConnectionView: View {
    @EnvironmentObject private var server: ServerModel
    @State private var urlText = ""
    @State private var urlInvalid = false
    @State private var email = ""
    @State private var password = ""
    @State private var signInError: String?
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("No public CSCS server is operated at present. Research, records and simulations in this app need no server.")
                        .font(.footnote)
                    Text("To compare with a self-hosted CSCS web build, enter its address. On an iPhone, “localhost” is the iPhone itself, not your Mac: use the Mac's address on the same network (for example 192.168.1.20 with the server's port). Plain http is accepted only for local network addresses.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                Section("Research server (optional)") {
                    TextField("https://… or http://192.168.…", text: $urlText)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .accessibilityIdentifier("serverURL")
                    if urlInvalid {
                        Text("Enter an https address, or an http address on the local network.").font(.caption).foregroundStyle(.red)
                    }
                    HStack {
                        Button("Save and check") {
                            urlInvalid = !server.setURL(urlText)
                            if !urlInvalid { Task { await server.refresh() } }
                        }
                        .accessibilityIdentifier("saveServer")
                        Spacer()
                        if server.url != nil {
                            Button("Forget server", role: .destructive) { server.clear(); urlText = "" }
                        }
                    }
                }
                Section("Observed state") {
                    stateRow
                    if server.url != nil {
                        Button("Check again") { Task { await server.refresh() } }.accessibilityIdentifier("recheck")
                    }
                }
                if case .reachable = server.state { accountSection }
                Section {
                    availability(String(localized: "Local research, records and simulations"), String(localized: "Available offline"), true)
                    availability(String(localized: "AI assistance"), String(localized: "Not included in the app. The web build runs it only against a local model on its own server."), false)
                    availability(String(localized: "Collaboration, federation and governance"), String(localized: "Not available in this version of the app. They run in the CSCS web build on a server you operate."), false)
                    availability(String(localized: "Posting or sharing with other researchers"), String(localized: "Not available. Export a record and share it yourself through the Share Sheet."), false)
                } header: {
                    Text("Availability")
                }
            }
            .navigationTitle("Connection")
            .onAppear { urlText = server.url?.absoluteString ?? "" }
        }
    }

    @ViewBuilder private var stateRow: some View {
        switch server.state {
        case .notConfigured:
            Label("No server configured", systemImage: "circle.dashed").accessibilityIdentifier("state.none")
        case .checking:
            HStack { ProgressView(); Text("Checking…") }
        case .unreachable(let why):
            VStack(alignment: .leading) {
                Label("Not reachable", systemImage: "wifi.slash").foregroundStyle(.orange)
                Text(why).font(.caption).foregroundStyle(.secondary)
            }
            .accessibilityIdentifier("state.unreachable")
        case .error(let code):
            Label("The server answered with HTTP \(code)", systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
        case .reachable(let h):
            VStack(alignment: .leading, spacing: 4) {
                Label(h.status == "ok" ? String(localized: "Reachable") : String(localized: "Reachable, degraded"),
                      systemImage: h.status == "ok" ? "checkmark.circle" : "exclamationmark.circle")
                    .foregroundStyle(h.status == "ok" ? .green : .orange)
                Text("Database: \(h.db) · AI: \(h.ai) · Mode: \(h.mode)").font(.caption)
                Text("Checked \(h.checkedAt.formatted(date: .omitted, time: .standard)). This shows what the server reported, not that it is a production service.")
                    .font(.caption2).foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("state.reachable")
        }
    }

    @ViewBuilder private var accountSection: some View {
        Section {
            switch server.session {
            case .signedIn(let name, let role, let org):
                LabeledContent("Signed in", value: name)
                LabeledContent("Role", value: role)
                if let org { LabeledContent("Organisation", value: org) }
                Button("Sign out", role: .destructive) { Task { await server.signOut() } }
            case .expired:
                Label("Your session on this server has expired. Sign in again.", systemImage: "clock.badge.exclamationmark")
                    .foregroundStyle(.orange).accessibilityIdentifier("session.expired")
                signInFields
            case .unknown(let why):
                Text(why).font(.caption).foregroundStyle(.secondary)
                signInFields
            case .signedOut:
                signInFields
            }
        } header: {
            Text("Account on this server")
        } footer: {
            Text("Accounts are created and deleted by the organisation that runs the server; this app does not create accounts. Only the session token is kept, in the Keychain; the password is never stored.")
        }
    }

    @ViewBuilder private var signInFields: some View {
        TextField("Email", text: $email).textContentType(.username).keyboardType(.emailAddress)
            .textInputAutocapitalization(.never).autocorrectionDisabled()
        SecureField("Password", text: $password).textContentType(.password)
        if let signInError { Text(signInError).font(.caption).foregroundStyle(.red) }
        Button(busy ? LocalizedStringKey("Signing in…") : LocalizedStringKey("Sign in")) {
            busy = true
            Task {
                do { try await server.signIn(email: email, password: password); signInError = nil; password = "" }
                catch { signInError = error.localizedDescription }
                busy = false
            }
        }
        .disabled(busy || email.isEmpty || password.isEmpty)
    }

    private func availability(_ title: String, _ detail: String, _ on: Bool) -> some View {
        HStack(alignment: .top) {
            Image(systemName: on ? "checkmark.circle.fill" : "minus.circle").foregroundStyle(on ? .green : .secondary)
            VStack(alignment: .leading) {
                Text(title)
                Text(detail).font(.caption).foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
