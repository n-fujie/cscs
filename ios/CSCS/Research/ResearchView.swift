import SwiftUI
import SwiftData

/// Research mode: every theory module of Books I–VII, IROS and Recourse After Approval, computed on the device.
struct ResearchView: View {
    private let catalogue = Catalogue.shared
    @State private var path: [Catalogue.Module] = []

    var body: some View {
        NavigationStack(path: $path) {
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
        #if DEBUG
        .onAppear { if let op = Shot.moduleOp, path.isEmpty, let m = catalogue.modules.first(where: { $0.op == op }) { path = [m] } }
        #endif
    }
}

struct ModuleRunView: View {
    let module: Catalogue.Module
    @Environment(\.modelContext) private var context
    @Query(sort: \ResearchRecord.updatedAt, order: .reverse) private var records: [ResearchRecord]

    @State private var argsText = ""
    @State private var running = false
    @State private var runID = UUID()
    @State private var stoppedNote = false
    @State private var response: EngineResponse?
    @State private var tree: JSONNode?
    @State private var savedMessage: String?
    @State private var showArgs = false
    @ObservedObject private var activity = EngineActivity.shared

    var body: some View {
        ScrollViewReader { proxy in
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
                    .disabled(running || activity.isBusy)
                    .accessibilityIdentifier("runButton")
                    if running {
                        Button(role: .destructive) { stop() } label: { Label("Stop", systemImage: "stop.circle") }
                            .accessibilityIdentifier("stopButton")
                    }
                    engineStatus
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
                            Label(errorText(r.error), systemImage: "exclamationmark.triangle")
                                .foregroundStyle(.red)
                                .accessibilityIdentifier("runError")
                        }
                    }
                    .id("result")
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
                            ResearchBanner()
                            JSONTreeView(node: tree)
                        }
                        .id("values")
                        .accessibilityIdentifier("resultTree")
                    }
                }
            }
            .navigationTitle(module.title.localized)
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                if argsText.isEmpty { argsText = module.args.prettyText }
                #if DEBUG
                if Shot.moduleOp == module.op, response == nil {
                    Task { await run(); try? await Task.sleep(for: .milliseconds(300)); withAnimation { proxy.scrollTo("result", anchor: .top) } }
                }
                #endif
            }
        }
    }

    /// Engine messages name the field in English (as in the JSON input); the explanation around them is localized.
    private func errorText(_ e: String?) -> String {
        guard let e else { return String(localized: "The run failed") }
        if e.hasPrefix("invalid_input: ") { return String(localized: "The input was refused: \(String(e.dropFirst(15)))") }
        if e == "engine_busy" { return String(localized: "The engine is still busy with another computation. Try again when it has ended.") }
        if e.hasPrefix("engine_error: ") { return String(localized: "The engine could not complete this run: \(String(e.dropFirst(14)))") }
        return e
    }

    private func kindLabel(_ k: String?) -> String {
        switch k {
        case "research_simulation": return String(localized: "Research simulation")
        case "reference": return String(localized: "Reference")
        case "check": return String(localized: "Check (research use)")
        default: return k ?? "—"
        }
    }

    private func stop() {
        runID = UUID()   // a result that arrives for the old id is discarded
        running = false
        stoppedNote = true
        activity.discard()
    }

    /// The engine's real state: a stopped run is shown as still computing until the engine has returned.
    @ViewBuilder private var engineStatus: some View {
        switch activity.state {
        case let .finishingDiscarded(op, _, stoppedAt):
            TimelineView(.periodic(from: stoppedAt, by: 1)) { ctx in
                HStack(alignment: .top, spacing: 8) {
                    ProgressView()
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Stopped. The result will not be shown or saved.")
                        Text("The discarded computation (\(op)) is still running on the engine and cannot be interrupted. New runs are blocked until it ends: \(Int(ctx.date.timeIntervalSince(stoppedAt))) s since Stop.")
                            .foregroundStyle(.secondary)
                    }
                }
                .font(.caption)
            }
            .accessibilityIdentifier("engineFinishingDiscarded")
        case let .running(op, _) where !running:
            Label("The engine is busy with another run (\(op)). This module can run when it ends.", systemImage: "hourglass")
                .font(.caption).foregroundStyle(.secondary)
                .accessibilityIdentifier("engineBusyElsewhere")
        case .idle where stoppedNote:
            Label("The discarded computation has ended and the engine is free. Its result was not kept.", systemImage: "checkmark.circle")
                .font(.caption).foregroundStyle(.secondary)
                .accessibilityIdentifier("engineFreedAfterStop")
        default:
            EmptyView()
        }
    }

    private func run() async {
        guard !running, !activity.isBusy else { return }
        let id = UUID()
        runID = id
        running = true
        stoppedNote = false
        savedMessage = nil
        let args = argsText.trimmingCharacters(in: .whitespacesAndNewlines)
        if (try? JSONSerialization.jsonObject(with: Data(args.utf8))) == nil {
            response = EngineResponse(ok: false, op: module.op, kind: nil, source: nil, engine: nil, error: String(localized: "The input is not valid JSON."), resultJSON: nil, elapsed: 0)
            tree = nil
            running = false
            return
        }
        let r = await Engine.shared.run(module.op, argsJSON: args)
        guard runID == id else { return }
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
