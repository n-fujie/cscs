import Foundation
import SwiftData
import CryptoKit

/// A local research record: a note, imported files and saved simulation results. Stays on this device;
/// nothing is uploaded. Every attachment and saved result carries its SHA-256 for later integrity checks.
@Model
final class ResearchRecord {
    var id: UUID
    var title: String
    var notes: String
    var createdAt: Date
    var updatedAt: Date
    @Relationship(deleteRule: .cascade, inverse: \RecordItem.record) var items: [RecordItem]

    init(title: String, notes: String = "") {
        id = UUID()
        self.title = title
        self.notes = notes
        createdAt = .now
        updatedAt = .now
        items = []
    }
}

@Model
final class RecordItem {
    enum Kind: String, Codable { case file, simulation }

    var id: UUID
    var kindRaw: String
    var name: String
    /// File name inside the app's protected attachments folder.
    var storedName: String
    var byteCount: Int
    var sha256: String
    var addedAt: Date
    /// For simulations: operation, arguments, engine version and source, so a result can be rerun.
    var op: String?
    var argsJSON: String?
    var engine: String?
    var source: String?
    var resultKind: String?
    var record: ResearchRecord?

    var kind: Kind { Kind(rawValue: kindRaw) ?? .file }

    init(kind: Kind, name: String, storedName: String, byteCount: Int, sha256: String) {
        id = UUID()
        kindRaw = kind.rawValue
        self.name = name
        self.storedName = storedName
        self.byteCount = byteCount
        self.sha256 = sha256
        addedAt = .now
    }
}

enum RecordStore {
    static func makeContainer(inMemory: Bool) -> ModelContainer {
        let schema = Schema([ResearchRecord.self, RecordItem.self])
        if inMemory {
            return try! ModelContainer(for: schema, configurations: ModelConfiguration(isStoredInMemoryOnly: true))
        }
        let dir = FileStore.supportDirectory
        let config = ModelConfiguration(schema: schema, url: dir.appendingPathComponent("records.store"))
        let container = try! ModelContainer(for: schema, configurations: config)
        // The store stays readable after first unlock so a save that finishes while the device locks does not fail;
        // attachments (the research material itself) use complete protection.
        FileStore.protect(dir, .completeUntilFirstUserAuthentication)
        return container
    }

    /// Deletes every record and every stored file. Used by Settings › Delete all data.
    @MainActor static func deleteAll(in context: ModelContext) throws {
        // Object by object: a store-level batch delete is refused by the record ↔ item relationship.
        for r in try context.fetch(FetchDescriptor<ResearchRecord>()) { context.delete(r) }
        for i in try context.fetch(FetchDescriptor<RecordItem>()) { context.delete(i) }
        try context.save()
        FileStore.removeAllAttachments()
    }
}

/// Attachments live in Application Support/Attachments with complete file protection (unreadable while the
/// device is locked) and are excluded from iCloud backup, because they may be unpublished research material.
enum FileStore {
    static var supportDirectory: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("CSCS", isDirectory: true)
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        return base
    }

    static var attachmentsDirectory: URL {
        let d = supportDirectory.appendingPathComponent("Attachments", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        protect(d)
        return d
    }

    static func protect(_ url: URL, _ type: FileProtectionType = .complete) {
        try? FileManager.default.setAttributes([.protectionKey: type], ofItemAtPath: url.path)
        var u = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? u.setResourceValues(values)
    }

    static func url(for storedName: String) -> URL { attachmentsDirectory.appendingPathComponent(storedName) }

    /// Copies a picked file into the protected folder, hashing it while copying.
    static func importFile(from source: URL) throws -> (storedName: String, bytes: Int, sha256: String) {
        let scoped = source.startAccessingSecurityScopedResource()
        defer { if scoped { source.stopAccessingSecurityScopedResource() } }
        let stored = UUID().uuidString + (source.pathExtension.isEmpty ? "" : "." + source.pathExtension)
        let dest = url(for: stored)
        guard let input = InputStream(url: source) else { throw CocoaError(.fileReadNoSuchFile) }
        FileManager.default.createFile(atPath: dest.path, contents: nil, attributes: [.protectionKey: FileProtectionType.complete])
        let out = try FileHandle(forWritingTo: dest)
        defer { try? out.close() }
        input.open()
        defer { input.close() }
        var hasher = SHA256()
        var total = 0
        let size = 1 << 16
        var buffer = [UInt8](repeating: 0, count: size)
        while true {
            let n = input.read(&buffer, maxLength: size)
            if n < 0 { throw input.streamError ?? CocoaError(.fileReadUnknown) }
            if n == 0 { break }
            let chunk = Data(buffer[0..<n])
            hasher.update(data: chunk)
            try out.write(contentsOf: chunk)
            total += n
        }
        return (stored, total, hex(hasher.finalize()))
    }

    static func write(_ data: Data, ext: String) throws -> (storedName: String, sha256: String) {
        let stored = UUID().uuidString + "." + ext
        try data.write(to: url(for: stored), options: [.atomic, .completeFileProtection])
        return (stored, sha256(data))
    }

    /// Recomputes the hash of a stored file; nil if the file is missing.
    static func currentHash(of storedName: String) -> String? {
        guard let h = FileHandle(forReadingAtPath: url(for: storedName).path) else { return nil }
        defer { try? h.close() }
        var hasher = SHA256()
        while let chunk = try? h.read(upToCount: 1 << 16), !chunk.isEmpty { hasher.update(data: chunk) }
        return hex(hasher.finalize())
    }

    static func remove(_ storedName: String) { try? FileManager.default.removeItem(at: url(for: storedName)) }

    static func removeAllAttachments() {
        let d = attachmentsDirectory
        for f in (try? FileManager.default.contentsOfDirectory(at: d, includingPropertiesForKeys: nil)) ?? [] {
            try? FileManager.default.removeItem(at: f)
        }
    }

    static func sha256(_ data: Data) -> String { hex(SHA256.hash(data: data)) }
    static func hex(_ d: SHA256.Digest) -> String { d.map { String(format: "%02x", $0) }.joined() }
}
