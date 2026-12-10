// Builds the iOS app's pages for the official site (https://cscs.painstitute.io, static, repository root):
//   /app/support/  /app/privacy/  /app/terms/
// Privacy and terms are generated from the texts bundled in the app (ios/CSCS/Resources/{privacy,terms}.{en,ja}.txt),
// so the site and the app say the same thing. Run: node ios/AppStore/site-pages.mjs
// The pages are only written here; publishing them is a deployment of the site and needs the operator's approval.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const res = path.join(root, "ios/CSCS/Resources");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const linkify = (s) => esc(s).replace(/https:\/\/[^\s)（）]+/g, (u) => `<a href="${u}">${u}</a>`);

/** Plain text of the bundled policy → HTML: first line is the title, "Summary:"/"要約：" a lead, numbered lines headings, "•"/"・" list items. */
function textToHtml(txt) {
  const lines = txt.trim().split("\n");
  const out = []; let list = false;
  const close = () => { if (list) { out.push("</ul>"); list = false; } };
  for (const raw of lines.slice(1)) {
    const l = raw.trim();
    if (!l) { close(); continue; }
    if (/^[•・]/.test(l)) { if (!list) { out.push("<ul>"); list = true; } out.push(`<li>${linkify(l.replace(/^[•・]\s*/, ""))}</li>`); continue; }
    close();
    const m = l.match(/^(\d+)\.\s*(.*)$/);
    if (m) {
      // "1. Heading" on its own line, or "2. Heading. Body…" / "２. 見出し　本文" on one line
      const [, n, rest] = m;
      const split = rest.match(/^([^.。　]+?)(?:[.。]\s+|　)(.+)$/);
      if (split) out.push(`<h3>${n}. ${esc(split[1])}</h3><p>${linkify(split[2])}</p>`);
      else out.push(`<h3>${n}. ${esc(rest)}</h3>`);
      continue;
    }
    out.push(`<p>${linkify(l)}</p>`);
  }
  close();
  return { title: lines[0], body: out.join("\n") };
}

const page = (slug, title, description, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="https://cscs.painstitute.io/app/${slug}/">
<link rel="icon" href="../../favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="../../assets/apple-touch-icon.png">
<meta name="theme-color" content="#f6f7f4">
<link rel="stylesheet" href="../../style.css">
<style>
  .doc { max-width: 760px; padding-top: 48px; padding-bottom: 64px; }
  .doc h1 { font-family: var(--serif); font-size: clamp(26px, 3.4vw, 36px); line-height: 1.3; margin-bottom: 8px; }
  .doc h2 { font-size: 13px; letter-spacing: .2em; text-transform: uppercase; color: var(--muted); margin: 48px 0 12px; padding-top: 24px; border-top: 1px solid var(--line); }
  .doc h3 { font-size: 16px; margin: 24px 0 6px; }
  .doc p, .doc li { margin: 6px 0; }
  .doc ul { padding-left: 1.3em; }
  .doc .tabs { display: flex; gap: 16px; font-size: 14px; margin: 16px 0 8px; }
  .doc .pending { background: #fff7d6; padding: 2px 4px; }
</style>
</head>
<body>
<header class="top">
  <a class="mark" href="../../"><img src="../../assets/icon-192.png" alt="" width="26" height="26">CSCS</a>
  <nav aria-label="App pages">
    <a href="../support/">Support</a>
    <a href="../privacy/">Privacy</a>
    <a href="../terms/">Terms</a>
  </nav>
</header>
<main class="doc">
${body}
</main>
<footer>
  <span>© 2026 CSCS — Credit Score Communism System · Naoto Fujie · P/A Institute</span>
  <span>An independent research and development project · Not a financial, medical or credit service</span>
</footer>
</body>
</html>
`;
const pending = (s) => s.replace(/\[([^\]]*to be entered[^\]]*)\]|［([^］]*記入[^］]*)］/g, (m) => `<span class="pending">${m}</span>`);

for (const kind of ["privacy", "terms"]) {
  const en = textToHtml(fs.readFileSync(path.join(res, `${kind}.en.txt`), "utf8"));
  const ja = textToHtml(fs.readFileSync(path.join(res, `${kind}.ja.txt`), "utf8"));
  const body = `<h1>${esc(en.title)}</h1>
<div class="tabs"><a href="#en">English</a><a href="#ja" lang="ja">日本語</a></div>
<section id="en" class="policy">${pending(en.body)}</section>
<h2 id="ja" lang="ja">日本語</h2>
<section lang="ja" class="policy"><h1>${esc(ja.title)}</h1>${pending(ja.body)}</section>`;
  write(kind, page(kind, en.title, kind === "privacy" ? "Privacy policy of the CSCS iOS app: it collects no data." : "Terms of use of the CSCS iOS app.", body));
}

const support = `<h1>CSCS for iPhone and iPad — Support</h1>
<div class="tabs"><a href="#en">English</a><a href="#ja" lang="ja">日本語</a></div>
<section id="en">
<p>CSCS (Credit Score Communism System) is an educational and research app by Naoto Fujie, P/A Institute, for the seven-book CSCS monograph and Recourse After Approval. It runs the theory's institutional simulations, reference tables and rule checks on the device, offline, and keeps research records with SHA-256 integrity checks.</p>
<h3>Requirements</h3>
<p>iPhone or iPad with iOS 17 or later. English and Japanese. Free; no advertising, no in-app purchases, no account.</p>
<h3>Frequently asked questions</h3>
<ul>
<li><b>Does it need an internet connection, a server or AI?</b> No. Every simulation and check runs on the device. The app contains no AI.</li>
<li><b>What is the Connection tab?</b> Optional. If you run the CSCS web build yourself, the app can show the status that server reports and sign in to an account on it. No public CSCS server is operated, and the app never shows one as running.</li>
<li><b>“localhost” does not work from my iPhone.</b> On an iPhone, localhost is the iPhone itself. Use the Mac's address on the same network (for example 192.168.1.20 with the server's port).</li>
<li><b>Does the app score or rank people?</b> No. It computes no credit score, ranking, crime prediction, exclusion or punishment of anyone. Every result is a research simulation on a synthetic model, not an institutional decision and not evidence that an institution works in practice.</li>
<li><b>Does it offer financial, lending, payment, legal, real-estate, employment or credit-screening services?</b> No.</li>
<li><b>How do I check that a stored file has not changed?</b> Open the record and tap “Verify integrity”; the app recomputes each SHA-256 and shows any mismatch.</li>
<li><b>How do I delete my data?</b> Settings › “Delete all data on this device”. Deleting the app also removes everything. The app collects no data, so nothing is held elsewhere.</li>
<li><b>Face ID lock</b> is optional (Settings). iOS checks Face ID / passcode; the app never receives biometric data.</li>
</ul>
<h3>Contact</h3>
<p><a href="mailto:llcterraio@gmail.com">llcterraio@gmail.com</a></p>
<p><a href="../privacy/">Privacy policy</a> · <a href="../terms/">Terms of use</a></p>
</section>
<h2 id="ja" lang="ja">日本語</h2>
<section lang="ja">
<p>CSCS（Credit Score Communism System）は、Naoto Fujie（P/A Institute）による、全7巻のCSCSモノグラフと『承認後の救済』のための教育・研究用アプリです。理論の制度シミュレーション、参照表、規則の検査を端末上でオフラインに実行し、SHA-256による整合性検証つきの研究記録を保管します。</p>
<h3>動作環境</h3>
<p>iOS 17以降のiPhone・iPad。英語・日本語。無料。広告、アプリ内課金、アカウントはありません。</p>
<h3>よくある質問</h3>
<ul>
<li><b>インターネット接続、サーバー、AIは必要ですか。</b>不要です。シミュレーションと検査はすべて端末上で実行されます。アプリにAIは含まれていません。</li>
<li><b>「接続」タブとは何ですか。</b>任意の機能です。CSCSウェブ版をご自身で運用している場合、そのサーバーが報告する状態を表示し、そのサーバーのアカウントでサインインできます。公開のCSCSサーバーは運用しておらず、アプリが稼働中と表示することもありません。</li>
<li><b>iPhoneから「localhost」につながりません。</b>iPhone上のlocalhostはiPhone自身を指します。同じネットワーク上のMacのアドレス（例：192.168.1.20 とサーバーのポート番号）を入力してください。</li>
<li><b>人物を採点・ランク付けしますか。</b>しません。誰の信用スコア、ランキング、犯罪予測、排除、処罰も算出しません。すべての結果は合成モデルによる研究用シミュレーションであり、制度上の決定でも、制度が実社会で機能することの証拠でもありません。</li>
<li><b>金融、貸付、決済、法律、不動産、雇用・与信審査のサービスを提供しますか。</b>提供しません。</li>
<li><b>保存したファイルが変わっていないことを確かめるには。</b>記録を開いて「整合性を検証」をタップします。各SHA-256を再計算し、不一致があれば表示します。</li>
<li><b>データを削除するには。</b>「設定」›「この端末のデータをすべて削除」。アプリを削除してもすべて消えます。アプリはデータを収集しないため、他の場所には何も残りません。</li>
<li><b>Face IDロック</b>は任意です（「設定」）。確認はiOSが行い、アプリが生体情報を受け取ることはありません。</li>
</ul>
<h3>お問い合わせ</h3>
<p><a href="mailto:llcterraio@gmail.com">llcterraio@gmail.com</a></p>
<p><a href="../privacy/#ja">プライバシーポリシー</a> · <a href="../terms/#ja">利用規約</a></p>
</section>`;
write("support", page("support", "CSCS for iPhone and iPad — Support", "Support for the CSCS iOS app: requirements, questions, contact.", support));

function write(slug, html) {
  const dir = path.join(root, "app", slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
  console.log("wrote", path.relative(root, path.join(dir, "index.html")));
}
