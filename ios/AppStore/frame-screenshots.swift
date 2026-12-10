// Puts a feature caption above each real screenshot (the screen itself is not altered) and writes App Store
// JPEGs without alpha. Run: swift ios/AppStore/frame-screenshots.swift <screenshots-dir> <out-dir>
// Input: <dir>/<set>/<lang>/<NN-name>.png  Output: <out>/<en-US|ja>/<set>-<NN-name>.jpg (same pixel size as input)
import AppKit

let captions: [String: [String: (String, String)]] = [
    "en": [
        "01-research": ("25 research modules", "The seven-book CSCS theory, runnable on your device"),
        "02-panel2-result": ("Simulate on device", "Recourse After Approval: run time, source and SHA-256 for every result"),
        "03-rsrs-scheduler": ("RSRS scheduler", "Seeded, reproducible policy comparison"),
        "04-msoi-atlas": ("MSOI atlas", "MS0–MS10 scales, five S's and relation checks"),
        "05-wdt-study-one": ("WDT · RDT · CDT", "Study I: 384 worlds beside the printed table"),
        "06-governance-gates": ("Institutional governance", "Joint-governance gates checked on example data"),
        "07-record-verified": ("Evidence integrity", "Every stored file re-hashed and verified"),
        "08-settings": ("Private by design", "Offline · no account · no data collected"),
    ],
    "ja": [
        "01-research": ("25の研究モジュール", "全7巻のCSCS理論を、この端末で実行"),
        "02-panel2-result": ("端末上でシミュレーション", "承認後の救済：計算時間・出典・SHA-256をすべての結果に表示"),
        "03-rsrs-scheduler": ("RSRSスケジューラ", "シード付きで再現できる方針比較"),
        "04-msoi-atlas": ("MSOIアトラス", "MS0–MS10の尺度、5つのS、関係検査"),
        "05-wdt-study-one": ("WDT・RDT・CDT", "Study I：384世界を原本の表と並べて"),
        "06-governance-gates": ("制度ガバナンス", "共同統治ゲートを例示データで検査"),
        "07-record-verified": ("証拠の整合性", "保管ファイルをすべて再計算して検証"),
        "08-settings": ("プライバシー重視", "オフライン・アカウント不要・データ収集なし"),
    ],
]

let args = CommandLine.arguments
let src = URL(fileURLWithPath: args[1]), out = URL(fileURLWithPath: args[2])
let fm = FileManager.default
let background = NSColor(srgbRed: 0.07, green: 0.11, blue: 0.20, alpha: 1)
let accent = NSColor(srgbRed: 0.98, green: 0.86, blue: 0.45, alpha: 1)

func render(_ shot: NSImage, pixelsW: Int, pixelsH: Int, title: String, sub: String) -> Data {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixelsW, pixelsHigh: pixelsH, bitsPerSample: 8,
                               samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                               bytesPerRow: 0, bitsPerPixel: 0)!
    // drawn opaque into an RGBA surface (AppKit cannot draw into 24-bit RGB); JPEG output carries no alpha
    rep.size = NSSize(width: pixelsW, height: pixelsH)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let W = CGFloat(pixelsW), H = CGFloat(pixelsH)
    background.setFill(); NSRect(x: 0, y: 0, width: W, height: H).fill()
    let wide = W / H > 0.6   // iPad
    let top = H * (wide ? 0.17 : 0.20)
    let para = NSMutableParagraphStyle(); para.alignment = .center; para.lineBreakMode = .byWordWrapping
    let titleFont = NSFont.systemFont(ofSize: W * (wide ? 0.052 : 0.072), weight: .bold)
    let subFont = NSFont.systemFont(ofSize: W * (wide ? 0.026 : 0.040), weight: .medium)
    let ta: [NSAttributedString.Key: Any] = [.font: titleFont, .foregroundColor: accent, .paragraphStyle: para]
    let sa: [NSAttributedString.Key: Any] = [.font: subFont, .foregroundColor: NSColor.white, .paragraphStyle: para]
    let margin = W * 0.07
    let tRect = NSRect(x: margin, y: H - top * 0.55, width: W - 2 * margin, height: top * 0.42)
    (title as NSString).draw(with: tRect, options: [.usesLineFragmentOrigin], attributes: ta)
    let sRect = NSRect(x: margin, y: H - top * 0.97, width: W - 2 * margin, height: top * 0.45)
    (sub as NSString).draw(with: sRect, options: [.usesLineFragmentOrigin], attributes: sa)
    // the real screen, scaled down whole, with rounded corners
    let avail = H - top - H * 0.03
    let scale = min(avail / H, (W - 2 * margin * 0.6) / W)
    let sw = W * scale, sh = H * scale
    let r = NSRect(x: (W - sw) / 2, y: H * 0.03, width: sw, height: sh)
    NSGraphicsContext.saveGraphicsState()
    NSBezierPath(roundedRect: r, xRadius: sw * 0.06, yRadius: sw * 0.06).addClip()
    shot.draw(in: r)
    NSGraphicsContext.restoreGraphicsState()
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .jpeg, properties: [.compressionFactor: 0.92])!
}

var count = 0
for set in try fm.contentsOfDirectory(atPath: src.path).sorted() where !set.hasPrefix(".") {
    for lang in ["en", "ja"] {
        let dir = src.appendingPathComponent(set).appendingPathComponent(lang)
        guard let files = try? fm.contentsOfDirectory(atPath: dir.path) else { continue }
        let loc = lang == "ja" ? "ja" : "en-US"
        let od = out.appendingPathComponent(loc)
        try fm.createDirectory(at: od, withIntermediateDirectories: true)
        for f in files.sorted() where f.hasSuffix(".png") {
            let name = String(f.dropLast(4))
            guard let cap = captions[lang]?[name], let img = NSImage(contentsOf: dir.appendingPathComponent(f)),
                  let px = img.representations.first else { print("skip \(set)/\(lang)/\(f)"); continue }
            let data = render(img, pixelsW: px.pixelsWide, pixelsH: px.pixelsHigh, title: cap.0, sub: cap.1)
            try data.write(to: od.appendingPathComponent("\(set)-\(name).jpg"))
            count += 1
        }
    }
}
print("framed \(count) screenshots into \(out.path)")
