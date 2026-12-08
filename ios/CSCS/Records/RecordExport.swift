import Foundation
#if canImport(UIKit)
import UIKit
#endif

/// JSON export: the record, its items with their SHA-256, and simulation results inline.
enum RecordExport {
    static func fileName(_ r: ResearchRecord) -> String { "cscs-record-\(r.id.uuidString.prefix(8)).json" }

    static func json(_ r: ResearchRecord) -> Data {
        let items: [[String: Any]] = r.items.sorted(by: { $0.addedAt < $1.addedAt }).map { i in
            var d: [String: Any] = ["kind": i.kindRaw, "name": i.name, "bytes": i.byteCount, "sha256": i.sha256,
                                    "addedAt": ISO8601DateFormatter().string(from: i.addedAt)]
            if let op = i.op { d["op"] = op }
            if let e = i.engine { d["engine"] = e }
            if let s = i.source { d["source"] = s }
            if let k = i.resultKind { d["resultKind"] = k }
            if let a = i.argsJSON, let o = try? JSONSerialization.jsonObject(with: Data(a.utf8)) { d["args"] = o }
            if i.kind == .simulation, let data = try? Data(contentsOf: FileStore.url(for: i.storedName)),
               let o = try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed]) { d["result"] = o }
            return d
        }
        let doc: [String: Any] = [
            "format": "cscs-research-record/1",
            "notice": "Research record. Simulation results are research simulations, not institutional decisions or decisions about any person.",
            "title": r.title, "notes": r.notes,
            "createdAt": ISO8601DateFormatter().string(from: r.createdAt),
            "updatedAt": ISO8601DateFormatter().string(from: r.updatedAt),
            "items": items,
        ]
        return (try? JSONSerialization.data(withJSONObject: doc, options: [.prettyPrinted, .sortedKeys])) ?? Data()
    }
}

#if canImport(UIKit)
/// A4 PDF of a record: title, notes, the research notice and every item with its SHA-256.
enum RecordPDF {
    static func fileName(_ r: ResearchRecord) -> String { "cscs-record-\(r.id.uuidString.prefix(8)).pdf" }

    static func render(_ r: ResearchRecord) -> Data {
        let page = CGRect(x: 0, y: 0, width: 595, height: 842)
        let margin: CGFloat = 48
        let width = page.width - margin * 2
        let format = UIGraphicsPDFRendererFormat()
        format.documentInfo = [kCGPDFContextTitle as String: r.title, kCGPDFContextCreator as String: "CSCS"]
        return UIGraphicsPDFRenderer(bounds: page, format: format).pdfData { ctx in
            var y: CGFloat = margin
            func newPage() { ctx.beginPage(); y = margin }
            func draw(_ s: String, _ font: UIFont, _ color: UIColor = .black, gap: CGFloat = 6) {
                let attr: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color]
                let h = ceil((s as NSString).boundingRect(with: CGSize(width: width, height: .greatestFiniteMagnitude),
                                                          options: [.usesLineFragmentOrigin], attributes: attr, context: nil).height)
                if y + h > page.height - margin { newPage() }
                (s as NSString).draw(with: CGRect(x: margin, y: y, width: width, height: h), options: [.usesLineFragmentOrigin], attributes: attr, context: nil)
                y += h + gap
            }
            newPage()
            draw("CSCS — " + String(localized: "Research record"), .systemFont(ofSize: 10), .darkGray)
            draw(r.title, .boldSystemFont(ofSize: 20))
            draw(String(localized: "Research simulation. Not an institutional decision, and never a decision about a person."), .italicSystemFont(ofSize: 10), .darkGray, gap: 12)
            draw("\(String(localized: "Created")): \(r.createdAt.formatted())   \(String(localized: "Updated")): \(r.updatedAt.formatted())", .systemFont(ofSize: 9), .darkGray, gap: 12)
            if !r.notes.isEmpty { draw(r.notes, .systemFont(ofSize: 11), gap: 14) }
            for i in r.items.sorted(by: { $0.addedAt < $1.addedAt }) {
                draw(i.name, .boldSystemFont(ofSize: 12), gap: 2)
                var meta = "\(i.kindRaw) · \(ByteCountFormatter.string(fromByteCount: Int64(i.byteCount), countStyle: .file)) · \(i.addedAt.formatted())"
                if let op = i.op { meta += " · \(op) · \(i.engine ?? "")" }
                draw(meta, .systemFont(ofSize: 9), .darkGray, gap: 2)
                if let s = i.source { draw(s, .systemFont(ofSize: 9), .darkGray, gap: 2) }
                draw("SHA-256 " + i.sha256, .monospacedSystemFont(ofSize: 8, weight: .regular), .darkGray, gap: 12)
            }
        }
    }
}
#endif
