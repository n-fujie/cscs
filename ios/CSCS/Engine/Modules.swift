import Foundation

/// The research-mode catalogue (Resources/Modules.json): every engine operation with its book, bilingual title
/// and an editable example input. `ios/Engine/check-presets.mjs` runs every example through the engine.
struct Catalogue: Decodable {
    struct Text: Decodable, Hashable {
        let en: String
        let ja: String
        var localized: String { Locale.preferredLanguages.first?.hasPrefix("ja") == true ? ja : en }
    }
    struct Group: Decodable, Identifiable, Hashable {
        let id: String
        let title: Text
    }
    struct Module: Decodable, Identifiable, Hashable {
        let id: String
        let op: String
        let group: String
        let title: Text
        let summary: Text
        let args: JSONValue
        let heavy: Bool
    }
    let groups: [Group]
    let modules: [Module]

    static let shared: Catalogue = {
        guard let url = CSCSResources.url("Modules", "json"),
              let data = try? Data(contentsOf: url),
              let c = try? JSONDecoder().decode(Catalogue.self, from: data) else {
            return Catalogue(groups: [], modules: [])
        }
        return c
    }()

    func modules(in group: Group) -> [Module] { modules.filter { $0.group == group.id } }
}

/// A JSON value kept as written, so example inputs can be shown and edited.
enum JSONValue: Decodable, Hashable {
    case null, bool(Bool), number(Double), string(String), array([JSONValue]), object([String: JSONValue])

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let b = try? c.decode(Bool.self) { self = .bool(b) }
        else if let n = try? c.decode(Double.self) { self = .number(n) }
        else if let s = try? c.decode(String.self) { self = .string(s) }
        else if let a = try? c.decode([JSONValue].self) { self = .array(a) }
        else { self = .object(try c.decode([String: JSONValue].self)) }
    }

    var any: Any {
        switch self {
        case .null: return NSNull()
        case .bool(let b): return b
        case .number(let n): return n
        case .string(let s): return s
        case .array(let a): return a.map(\.any)
        case .object(let o): return o.mapValues(\.any)
        }
    }

    var prettyText: String {
        guard let d = try? JSONSerialization.data(withJSONObject: any, options: [.prettyPrinted, .sortedKeys, .fragmentsAllowed]) else { return "{}" }
        return String(decoding: d, as: UTF8.self)
    }
}
