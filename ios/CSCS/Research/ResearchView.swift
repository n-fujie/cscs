import SwiftUI
import SwiftData

/// Research mode: every theory module of Books I–VII, IROS and Recourse After Approval, computed on the device.
struct ResearchView: View {
    private let catalogue = Catalogue.shared

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ResearchBanner()
                        .listRowInsets(EdgeInsets(top: 8, leading: 12, bottom: 8, trailing: 12))
                    Text("Everything here runs on this device, without a server, an account or an AI model.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                ForEach(catalogue.groups) { group in
                    Section(group.title.localized) {
                        ForEach(catalogue.modules(in: group)) { m in
                            NavigationLink(value: m) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(m.title.localized)
                                    Text(m.op).font(.caption.monospaced()).foregroundStyle(.secondary)
                                }
                            }
                            .accessibilityIdentifier("module.\(m.id)")
                        }
                    }
                }
            }
            .navigationTitle("Research")
            .navigationDestination(for: Catalogue.Module.self) { ModuleRunView(module: $0) }
        }
    }
}

struct ModuleRunView: View {
    let module: Catalogue.Module
    @Environment(\.modelContext) private var context
    @Query(sort: \ResearchRecord.updatedAt, order: .reverse) private var records: [ResearchRecord]

    @State private var argsText = ""
    @State private var running = false
    @State private var response: EngineResponse?
    @State private var tree: JSONNode?
    @State private var savedMessage: String?
    @State private var showArgs = false

    var body: some View {
        List {
            Section {
                ResearchBanner()
                Text(module.summary.localized).font(.callout)
            }
            Section {
                DisclosureGroup(isExpanded: $showArgs) {
                    TextEditor(text: $argsText)
                        .font(.caption.monospaced())
                        .frame(minHeight: 140)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .accessibilityIdentifier("argsEditor")
                    Button("Restore example input") { argsText = module.args.prettyText }
                        .font(.footnote)
                } label: {
                    Text("Input (JSON)")
                }
                Button {
                    Task { await run() }
                } label: {
                    HStack {
                        Text(running ? LocalizedStringKey("Running…") : LocalizedStringKey("Run on this device"))
                        Spacer()
                        if running { ProgressView() }
                    }
                }
                .disabled(running)
                .accessibilityIdentifier("runButton")
                if module.heavy {
                    Text("This simulation is heavy; on a phone it can take from several seconds to a minute.")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
            if let r = response {
                Section("Result") {
                    if r.ok {
                        LabeledContent("Kind", value: kindLabel(r.kind))
                        LabeledContent("Source", value: r.source ?? "—")
                        LabeledContent("Engine", value: r.engine ?? "—")
                        LabeledContent("Time", value: String(format: "%.2f s", r.elapsed))
                        if let data = r.resultJSON {
                            LabeledContent("SHA-256") {
                                Text(FileStore.sha256(data).prefix(16) + "…").font(.caption.monospaced())
                            }
                        }
                    } else {
                        Label(r.error ?? "error", systemImage: "exclamationmark.triangle")
                            .foregroundStyle(.red)
                            .accessibilityIdentifier("runError")
                    }
                }
                if r.ok, let data = r.resultJSON {
                    Section {
                        Menu {
                            Button("New record") { save(data, r, to: nil) }
                            ForEach(records.prefix(8)) { rec in
                                Button(rec.title) { save(data, r, to: rec) }
                            }
                        } label: {
                            Label("Save to records", systemImage: "tray.and.arrow.down")
                        }
                        .accessibilityIdentifier("saveResult")
                        ShareLink(item: ExportFile(data: data, name: "\(module.op).json"), preview: SharePreview("\(module.op).json")) {
                            Label("Share JSON", systemImage: "square.and.arrow.up")
                        }
                        if let savedMessage { Text(savedMessage).font(.footnote).foregroundStyle(.secondary) }
                    }
                }
                if let tree {
                    Section("Values") {
                        JSONTreeView(node: tree)
                    }
                    .accessibilityIdentifier("resultTree")
                }
            }
        }
        .navigationTitle(module.title.localized)
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { if argsText.isEmpty { argsText = module.args.prettyText } }
    }

    private func kindLabel(_ k: String?) -> String {
        switch k {
        case "research_simulation": return String(localized: "Research simulation")
        case "reference": return String(localized: "Reference")
        case "check": return String(localized: "Check (research use)")
        default: return k ?? "—"
        }
    }

    private func run() async {
        running = true
        savedMessage = nil
        let args = argsText.trimmingCharacters(in: .whitespacesAndNewlines)
        if (try? JSONSerialization.jsonObject(with: Data(args.utf8))) == nil {
            response = EngineResponse(ok: false, op: module.op, kind: nil, source: nil, engine: nil, error: String(localized: "The input is not valid JSON."), resultJSON: nil, elapsed: 0)
            tree = nil
            running = false
            return
        }
        let r = await Engine.shared.run(module.op, argsJSON: args)
        response = r
        tree = r.resultJSON.flatMap { JSONNode.parse($0) }
        running = false
        UIAccessibility.post(notification: .announcement, argument: r.ok ? String(localized: "Result ready") : String(localized: "The run failed"))
    }

    private func save(_ data: Data, _ r: EngineResponse, to existing: ResearchRecord?) {
        do {
            let w = try FileStore.write(data, ext: "json")
            let item = RecordItem(kind: .simulation, name: module.title.localized, storedName: w.storedName, byteCount: data.count, sha256: w.sha256)
            item.op = module.op
            item.argsJSON = argsText
            item.engine = r.engine
            item.source = r.source
            item.resultKind = r.kind
            let rec = existing ?? ResearchRecord(title: module.title.localized)
            if existing == nil { context.insert(rec) }
            rec.items.append(item)
            rec.updatedAt = .now
            try context.save()
            savedMessage = String(localized: "Saved to “\(rec.title)”.")
        } catch {
            savedMessage = error.localizedDescription
        }
    }
}
