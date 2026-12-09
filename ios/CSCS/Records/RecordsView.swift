import SwiftUI
import SwiftData
import UniformTypeIdentifiers

struct RecordsView: View {
    @Environment(\.modelContext) private var context
    @Query(sort: \ResearchRecord.updatedAt, order: .reverse) private var records: [ResearchRecord]
    @State private var newTitle = ""
    @State private var adding = false
    @State private var path: [ResearchRecord] = []

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Section {
                    Text("Records are kept only on this device, protected while it is locked, and are not uploaded or backed up to iCloud by the app.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                if records.isEmpty {
                    ContentUnavailableView("No records", systemImage: "tray", description: Text("Create a record, import files, or save a simulation result from Research."))
                }
                ForEach(records) { r in
                    NavigationLink(value: r) {
                        VStack(alignment: .leading) {
                            Text(r.title)
                            Text("Items: \(r.items.count) · \(r.updatedAt.formatted(date: .abbreviated, time: .shortened))")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
                .onDelete { idx in
                    for i in idx { delete(records[i]) }
                }
            }
            .navigationTitle("Records")
            .navigationDestination(for: ResearchRecord.self) { RecordDetailView(record: $0) }
            .toolbar {
                Button { adding = true } label: { Label("New record", systemImage: "plus") }
                    .accessibilityIdentifier("newRecord")
            }
            #if DEBUG
            .task { if Shot.name == "record", records.isEmpty, let r = await Shot.seedRecord(in: context) { path = [r] } }
            #endif
            .alert("New record", isPresented: $adding) {
                TextField("Title", text: $newTitle).accessibilityIdentifier("newRecordTitle")
                Button("Create") {
                    let t = newTitle.trimmingCharacters(in: .whitespaces)
                    context.insert(ResearchRecord(title: t.isEmpty ? String(localized: "Untitled record") : t))
                    try? context.save()
                    newTitle = ""
                }
                Button("Cancel", role: .cancel) { newTitle = "" }
            }
        }
    }

    private func delete(_ r: ResearchRecord) {
        for item in r.items { FileStore.remove(item.storedName) }
        context.delete(r)
        try? context.save()
    }
}

struct RecordDetailView: View {
    @Bindable var record: ResearchRecord
    @Environment(\.modelContext) private var context
    @State private var importing = false
    @State private var status: String?
    @State private var verification: [UUID: Bool?] = [:]

    var body: some View {
        List {
            Section("Record") {
                TextField("Title", text: $record.title)
                TextField("Notes", text: $record.notes, axis: .vertical).lineLimit(3...12)
            }
            Section {
                ForEach(record.items.sorted(by: { $0.addedAt < $1.addedAt })) { item in
                    ItemRow(item: item, verified: verification[item.id] ?? nil)
                }
                .onDelete { idx in
                    let sorted = record.items.sorted(by: { $0.addedAt < $1.addedAt })
                    for i in idx {
                        FileStore.remove(sorted[i].storedName)
                        context.delete(sorted[i])
                    }
                    record.updatedAt = .now
                    try? context.save()
                }
                Button { importing = true } label: { Label("Import from Files", systemImage: "folder.badge.plus") }
                    .accessibilityIdentifier("importFile")
            } header: {
                Text("Items")
            } footer: {
                Text("Each item keeps the SHA-256 recorded when it was added. Verify recomputes it from the stored copy.")
            }
            Section {
                Button { verifyAll() } label: { Label("Verify integrity", systemImage: "checkmark.shield") }
                    .accessibilityIdentifier("verifyAll")
                ShareLink(item: ExportFile(data: RecordPDF.render(record), name: RecordPDF.fileName(record)),
                          preview: SharePreview(RecordPDF.fileName(record))) {
                    Label("Export PDF", systemImage: "doc.richtext")
                }
                ShareLink(item: ExportFile(data: RecordExport.json(record), name: RecordExport.fileName(record)),
                          preview: SharePreview(RecordExport.fileName(record))) {
                    Label("Export record (JSON)", systemImage: "curlybraces")
                }
                if let status { Text(status).font(.footnote).foregroundStyle(.secondary).accessibilityIdentifier("recordStatus") }
            }
        }
        .navigationTitle(record.title)
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: record.title) { _, _ in record.updatedAt = .now }
        .onDisappear { try? context.save() }
        #if DEBUG
        .task { if Shot.name == "record" { try? await Task.sleep(for: .milliseconds(400)); verifyAll() } }
        #endif
        .fileImporter(isPresented: $importing, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in
            switch result {
            case .success(let urls): importFiles(urls)
            case .failure(let e): status = e.localizedDescription
            }
        }
    }

    private func importFiles(_ urls: [URL]) {
        var added = 0
        for u in urls {
            do {
                let r = try FileStore.importFile(from: u)
                record.items.append(RecordItem(kind: .file, name: u.lastPathComponent, storedName: r.storedName, byteCount: r.bytes, sha256: r.sha256))
                added += 1
            } catch {
                status = error.localizedDescription
            }
        }
        record.updatedAt = .now
        try? context.save()
        if added > 0 { status = String(localized: "Imported \(added) file(s).") }
    }

    private func verifyAll() {
        var ok = 0, bad = 0
        for item in record.items {
            let same = FileStore.currentHash(of: item.storedName) == item.sha256
            verification[item.id] = same
            if same { ok += 1 } else { bad += 1 }
        }
        status = bad == 0 ? String(localized: "All \(ok) item(s) match their recorded SHA-256.") : String(localized: "\(bad) item(s) do not match their recorded SHA-256 or are missing.")
    }
}

private struct ItemRow: View {
    let item: RecordItem
    let verified: Bool?

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Image(systemName: item.kind == .simulation ? "function" : "doc")
                Text(item.name).lineLimit(2)
                Spacer()
                if let verified {
                    Image(systemName: verified ? "checkmark.seal.fill" : "xmark.octagon.fill")
                        .foregroundStyle(verified ? .green : .red)
                        .accessibilityLabel(verified ? Text("Verified") : Text("Mismatch"))
                }
            }
            if let op = item.op {
                Text("\(op) · \(item.engine ?? "")").font(.caption.monospaced()).foregroundStyle(.secondary)
            }
            Text("SHA-256 \(item.sha256)").font(.caption2.monospaced()).foregroundStyle(.secondary).lineLimit(1).truncationMode(.middle)
            Text(ByteCountFormatter.string(fromByteCount: Int64(item.byteCount), countStyle: .file)).font(.caption2).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }
}
