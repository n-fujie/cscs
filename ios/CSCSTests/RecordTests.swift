import XCTest
import SwiftData
#if SWIFT_PACKAGE
@testable import CSCSCore
#else
@testable import CSCS
#endif

final class RecordTests: XCTestCase {
    func testSHA256KnownVectors() {
        XCTAssertEqual(FileStore.sha256(Data("abc".utf8)), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        XCTAssertEqual(FileStore.sha256(Data()), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
    }

    func testImportHashesWhileCopyingAndDetectsTampering() throws {
        let src = FileManager.default.temporaryDirectory.appendingPathComponent("paper-\(UUID()).txt")
        let body = Data((0..<200_000).map { UInt8($0 % 251) })
        try body.write(to: src)
        let r = try FileStore.importFile(from: src)
        XCTAssertEqual(r.bytes, body.count)
        XCTAssertEqual(r.sha256, FileStore.sha256(body))
        XCTAssertEqual(FileStore.currentHash(of: r.storedName), r.sha256)
        #if os(iOS)
        let attrs = try FileManager.default.attributesOfItem(atPath: FileStore.url(for: r.storedName).path)
        XCTAssertEqual(attrs[.protectionKey] as? FileProtectionType, .complete)
        #endif
        // Tamper: one byte changed.
        var changed = body; changed[10] ^= 0xFF
        try changed.write(to: FileStore.url(for: r.storedName))
        XCTAssertNotEqual(FileStore.currentHash(of: r.storedName), r.sha256)
        FileStore.remove(r.storedName)
        XCTAssertNil(FileStore.currentHash(of: r.storedName))
    }

    /// A record survives the app being closed and reopened (a new container on the same store file).
    @MainActor func testRecordsPersistAcrossRestart() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("restart-\(UUID()).store")
        let schema = Schema([ResearchRecord.self, RecordItem.self])
        do {
            let c = try ModelContainer(for: schema, configurations: ModelConfiguration(schema: schema, url: url))
            let r = ResearchRecord(title: "Restart check")
            r.items.append(RecordItem(kind: .simulation, name: "x", storedName: "none", byteCount: 3, sha256: FileStore.sha256(Data("abc".utf8))))
            c.mainContext.insert(r)
            try c.mainContext.save()
        }
        let c2 = try ModelContainer(for: schema, configurations: ModelConfiguration(schema: schema, url: url))
        let all = try c2.mainContext.fetch(FetchDescriptor<ResearchRecord>())
        XCTAssertEqual(all.map(\.title), ["Restart check"])
        XCTAssertEqual(all.first?.items.first?.sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }

    @MainActor func testDeleteAllRemovesRecordsAndFiles() throws {
        let c = RecordStore.makeContainer(inMemory: true)
        let w = try FileStore.write(Data("result".utf8), ext: "json")
        let r = ResearchRecord(title: "to delete")
        r.items.append(RecordItem(kind: .simulation, name: "x", storedName: w.storedName, byteCount: 6, sha256: w.sha256))
        c.mainContext.insert(r)
        try c.mainContext.save()
        try RecordStore.deleteAll(in: c.mainContext)
        XCTAssertEqual(try c.mainContext.fetchCount(FetchDescriptor<ResearchRecord>()), 0)
        XCTAssertEqual(try c.mainContext.fetchCount(FetchDescriptor<RecordItem>()), 0)
        XCTAssertNil(FileStore.currentHash(of: w.storedName))
    }

    @MainActor func testExportsCarryHashesAndNotice() throws {
        let r = ResearchRecord(title: "Export")
        r.items.append(RecordItem(kind: .file, name: "a.pdf", storedName: "missing", byteCount: 1, sha256: String(repeating: "0", count: 64)))
        let o = try XCTUnwrap(JSONSerialization.jsonObject(with: RecordExport.json(r)) as? [String: Any])
        XCTAssertEqual(o["format"] as? String, "cscs-research-record/1")
        XCTAssertTrue((o["notice"] as? String ?? "").contains("not institutional decisions"))
        XCTAssertEqual((o["items"] as? [[String: Any]])?.first?["sha256"] as? String, String(repeating: "0", count: 64))
        #if canImport(UIKit)
        let pdf = RecordPDF.render(r)
        XCTAssertTrue(pdf.starts(with: Data("%PDF".utf8)))
        #endif
    }
}
