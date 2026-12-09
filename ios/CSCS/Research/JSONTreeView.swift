import SwiftUI
import UniformTypeIdentifiers

/// A result shown as it is: every value the engine returned, nested, with no summary score added.
struct JSONNode: Identifiable {
    let id = UUID()
    let key: String
    let value: String?
    let children: [JSONNode]?

    static func parse(_ data: Data) -> JSONNode? {
        guard let obj = try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed]) else { return nil }
        return make(key: "result", obj)
    }

    private static func make(key: String, _ v: Any) -> JSONNode {
        if let d = v as? [String: Any] {
            return JSONNode(key: key, value: nil, children: d.keys.sorted().map { make(key: $0, d[$0]!) })
        }
        if let a = v as? [Any] {
            if a.count <= 12, a.allSatisfy({ !($0 is [Any]) && !($0 is [String: Any]) }) {
                return JSONNode(key: key, value: "[" + a.map(scalar).joined(separator: ", ") + "]", children: nil)
            }
            return JSONNode(key: key, value: nil, children: a.enumerated().map { make(key: "[\($0.offset)]", $0.element) })
        }
        return JSONNode(key: key, value: scalar(v), children: nil)
    }

    private static func scalar(_ v: Any) -> String {
        if v is NSNull { return "null" }
        if let n = v as? NSNumber {
            if CFGetTypeID(n) == CFBooleanGetTypeID() { return n.boolValue ? "true" : "false" }
            let d = n.doubleValue
            if d == d.rounded(), abs(d) < 1e15 { return String(Int64(d)) }
            return String(format: "%.4g", d)
        }
        return String(describing: v)
    }
}

struct JSONTreeView: View {
    let node: JSONNode

    var body: some View {
        if let children = node.children {
            // Top-level groups of up to 12 values open at once, so a result is readable without tapping; larger ones stay closed.
            ForEach(children) { JSONRow(node: $0, startOpen: ($0.children?.count ?? 99) <= 12) }
        } else {
            JSONRow(node: node)
        }
    }
}

private struct JSONRow: View {
    let node: JSONNode
    @State private var open: Bool

    init(node: JSONNode, startOpen: Bool = false) {
        self.node = node
        _open = State(initialValue: startOpen)
    }

    var body: some View {
        if let children = node.children {
            DisclosureGroup(isExpanded: $open) {
                ForEach(children) { JSONRow(node: $0) }
            } label: {
                HStack {
                    Text(node.key).font(.callout.monospaced())
                    Spacer()
                    Text("\(children.count)").font(.caption).foregroundStyle(.secondary)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 2) {
                Text(node.key).font(.caption.monospaced()).foregroundStyle(.secondary)
                Text(node.value ?? "").font(.callout).textSelection(.enabled)
            }
            .accessibilityElement(children: .combine)
        }
    }
}

/// A file handed to the Share Sheet or the Files app.
struct ExportFile: Transferable {
    let data: Data
    let name: String

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .data) { f in
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(f.name)
            try f.data.write(to: url, options: [.atomic, .completeFileProtection])
            return SentTransferredFile(url)
        }
    }
}
