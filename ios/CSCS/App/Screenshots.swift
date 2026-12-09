import SwiftUI
import SwiftData

#if DEBUG
/// App Store screenshots, Debug builds only (compiled out of Release, so the submitted app has no such path).
/// `-shot <name>` opens one real screen of the app and, for result screens, runs the real engine on the module's
/// own example input. Nothing is drawn or faked. Used by ios/AppStore/take-screenshots.sh with an in-memory store.
enum Shot {
    static let name: String? = {
        let a = ProcessInfo.processInfo.arguments
        guard let i = a.firstIndex(of: "-shot"), i + 1 < a.count else { return nil }
        return a[i + 1]
    }()

    /// Tab of each shot: 0 Research, 1 Records, 2 Connection, 3 Settings.
    static var tab: Int {
        switch name {
        case "record": return 1
        case "connection": return 2
        case "settings": return 3
        default: return 0
        }
    }

    /// Module opened and run on appear.
    static var moduleOp: String? {
        switch name {
        case "panel2": return "recourse.panel2"
        case "rsrs": return "rsrs.compare"
        case "atlas": return "msoi.atlas"
        case "wdt": return "wdt.studyOne"
        case "gates": return "constitution.gates"
        default: return nil
        }
    }

    private static var ja: Bool { Locale.preferredLanguages.first?.hasPrefix("ja") ?? false }

    /// A record as a researcher would leave it: one saved Panel 2 result (computed now by the engine) and one note file.
    @MainActor
    static func seedRecord(in context: ModelContext) async -> ResearchRecord? {
        guard let m = Catalogue.shared.modules.first(where: { $0.op == "recourse.panel2" }) else { return nil }
        let r = await Engine.shared.run(m.op, argsJSON: m.args.prettyText)
        guard r.ok, let data = r.resultJSON, let w = try? FileStore.write(data, ext: "json") else { return nil }
        let rec = ResearchRecord(title: ja ? "承認後の救済 — パネル2の検討" : "Recourse after approval — Panel 2 study")
        rec.notes = ja ? "理想条件と複合ストレス条件の比較。合成モデルによる研究用シミュレーション。" : "Ideal and joint-stress profiles compared. Research simulation on a synthetic model."
        context.insert(rec)
        let item = RecordItem(kind: .simulation, name: m.title.localized, storedName: w.storedName, byteCount: data.count, sha256: w.sha256)
        item.op = m.op; item.argsJSON = m.args.prettyText; item.engine = r.engine; item.source = r.source; item.resultKind = r.kind
        rec.items.append(item)
        let note = Data((ja ? "読書メモ：§8–§12。結果は原本の表に合わせて調整していない。\n" : "Reading notes: §8–§12. Results are not tuned to the printed tables.\n").utf8)
        if let n = try? FileStore.write(note, ext: "txt") {
            rec.items.append(RecordItem(kind: .file, name: ja ? "読書メモ.txt" : "reading-notes.txt", storedName: n.storedName, byteCount: note.count, sha256: n.sha256))
        }
        try? context.save()
        return rec
    }
}
#endif
