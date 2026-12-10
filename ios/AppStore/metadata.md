# CSCS 1.0 — App Store metadata (ready to paste; operator fields marked)

Everything below describes only what build 1.0 (1) does. Fields marked **[operator]** must be filled by the operator;
nothing in them is invented here. Submission requires the operator's final approval (`ios/README.md`, "Release gate").

## App information

| Field | English (primary) | 日本語 |
|---|---|---|
| Name (≤30) | CSCS NETWORK (operator, app record 6845401088, 2026-12-10) | CSCS NETWORK |
| Display name (under the icon) | CSCS | CSCS |
| Subtitle (≤30) | Institutional Research Lab | 制度研究ラボ |
| Primary category | Education | 教育 |
| Secondary category | Productivity | 仕事効率化 |
| Price | Free (no in-app purchases, no advertising) | 無料（アプリ内課金・広告なし） |
| Devices | iPhone and iPad, iOS 17 or later | iPhone・iPad、iOS 17 以降 |
| Bundle ID | `io.platodesign.cscs` (operator's choice, 2026-12-10) | 同左 |
| Team | NAOTO FUJIE (4YPXSK4SM2), individual | 同左 |
| SKU | `cscs-ios-1` (suggestion) | — |
| Version / build | 1.0.0 (1) | — |
| Copyright | © 2026 Naoto Fujie | 同左 |
| Seller name | Naoto Fujie (individual; shown by Apple from the developer account) | 同左 |
| Support URL | `https://cscs.painstitute.io/app/support/` — **live only after the site update is deployed (approval needed)** | 同左（`#ja`） |
| Marketing URL | `https://cscs.painstitute.io/` | 同左 |
| Privacy policy URL | `https://cscs.painstitute.io/app/privacy/` — **live only after deployment** | 同左 |
| Support email | llcterraio@gmail.com | 同左 |

### Name and trademark check (App Store search 2026-12-09, re-checked 2026-12-10; no legal opinion)

App Store: no app is listed under the exact name "CSCS", but the acronym is widely used: *My CSCS – Official
CSCS App* (Construction Skills Certification Scheme Limited, UK), *CSCS Mobile*, *CSCS Native Scripting*,
*Cricket CSCS*, and many NSCA "CSCS" exam-prep apps. Whether "CSCS" alone is free is known only when App Store
Connect accepts it at app-record creation.

Trademarks (third-party register mirrors, not checked on USPTO TSDR, UKIPO or J-PlatPat):
- **US:** "CSCS" is a registered mark of the National Strength and Conditioning Association (reg. no. 2290968,
  registered 1999, renewed; a certification mark for strength-and-conditioning credentials). NSCA asks for
  "CSCS®" in use.
- **UK:** the Construction Skills Certification Scheme uses "CSCS" as its brand; its register entries were not
  checked.
- **Japan:** not checked (J-PlatPat).

Both marks cover other fields (fitness credentials, construction cards), not research software, but an
identical four-letter name invites confusion and a Guideline 5.2.1 complaint. **Recommendation:** submit as
**"CSCS: Institutional Research"** (28 characters), which says what the app is, and keep "CSCS" only as the
display name under the icon. **Decision (2026-12-10):** the operator created the record as **"CSCS NETWORK"** and kept it. "CSCS" alone remains possible if the operator accepts the risk after a register
search or legal advice. "CSCS — Credit Score Communism System" is 36 characters, over the 30-character limit.

## Keywords (≤100 bytes each)

- en: `institution,simulation,governance,research,theory,MSOI,RSRS,WDT,CDT,recourse,constitution,integrity`
- ja: `制度,シミュレーション,研究,統治,理論,救済,憲法,記録,整合性,MSOI,RSRS,WDT`

## Promotional text (≤170)

- en: Run the CSCS monograph's institutional models on your device — offline, with no account, no server and no data collected.
- ja: CSCS モノグラフの制度モデルを端末上で実行。オフラインで、アカウントもサーバーも不要、データ収集もありません。

## Description — English

CSCS (Credit Score Communism System) is an educational and research app for the seven-book CSCS monograph by
Naoto Fujie (P/A Institute) and its supplement, Recourse After Approval. The monograph studies how credit
institutions, the allocation of research resources, autonomous production, responsibility and institutional
revision could be designed. The app runs the theory's models and rule checks on your iPhone or iPad, offline.

INSTITUTIONAL SIMULATION
• Book II mechanism comparison (RCS), the integrated Book VII comparison, both Recourse After Approval panels and
  the six-case table, and the Book I reserve model (no money involved).
• Every input is editable JSON with stated bounds. Every result shows its source section, engine version,
  reproduction status and SHA-256.

RESEARCH OPERATIONAL-SHAPE REDISTRIBUTION SYSTEM (RSRS)
• Book V scheduler policies on a seeded instance, and the accounting model of Book V §12.

MSOI ATLAS
• The MS0–MS10 multi-scale atlas, the five S's and bridge kinds, and a relation check that refuses to deduce a
  social rule from a microphysical state (Book VI §4).

WDT / RDT / CDT
• Book III Study I shown beside the printed table, the WDT calculation, and the Book VII threshold, RDT × CDT and
  non-conversion checks.

INSTITUTIONAL GOVERNANCE
• Joint-governance gate check, time dividend, institutional expiry, IROS findings and the succession (migration)
  gate. These are research checks on example data; the app does not run votes or govern anything.

RESEARCH RECORDS AND EVIDENCE INTEGRITY VERIFICATION
• Keep notes, files from the Files app and saved results on this device. Each item keeps its SHA-256; "Verify
  integrity" recomputes it and reports any mismatch. Export a record as PDF or JSON through the Share Sheet.
• Optional Face ID / passcode lock. Delete all data at any time.

OPTIONAL SELF-HOSTED SERVER
• If you run the CSCS web build yourself, the app shows the status that server reports and can sign in to an
  account on it. No public CSCS server is operated, and the app never shows one as running.

WHAT CSCS NEVER DOES
The name refers to the theory under study. The app computes no credit score for anyone, ranks no one, predicts no
crime, and excludes or punishes no one. It offers no credit screening, lending, financial guarantee, payment,
real-estate brokerage, legal service or employment decision. Simulation figures come from synthetic models and do
not show that any institution works in practice. No AI and no server are needed, and the app collects no data.

## 説明 — 日本語

CSCS（Credit Score Communism System）は、Naoto Fujie（P/A Institute）による全7巻の CSCS モノグラフと、その補遺『承認後の救済（Recourse After Approval）』のための教育・研究用アプリです。モノグラフは、信用制度、研究資源の配分、自律生産、責任、制度の改訂をどう設計できるかを研究しています。アプリは、理論のモデルと規則の検査を iPhone・iPad 上でオフラインに実行します。

制度シミュレーション
・第II巻の機構比較（RCS）、第VII巻の統合比較、『承認後の救済』の第1・第2パネルと6事例表、第I巻の準備金モデル（実際のお金は扱いません）。
・入力はすべて、範囲を明示した JSON で編集できます。結果には、出典の節、エンジン版、再現状況、SHA-256 を表示します。

研究運用形態再分配システム（RSRS）
・第V巻のスケジューラ方針の比較（シード付きの事例）と、第V巻 §12 の会計モデル。

MSOI アトラス
・MS0–MS10 の多尺度アトラス、5つのS、橋渡しの種類。微視的な物理状態から社会規則を導く推論を退ける関係検査（第VI巻 §4）。

WDT / RDT / CDT
・第III巻 Study I を原本の表と並べて表示、WDT の計算、第VII巻の閾値・RDT×CDT・非転換の検査。

制度ガバナンス
・共同統治ゲートの検査、時間配当、制度の失効、IROS の所見と継承（移行）ゲート。いずれも例示データに対する研究用の検査で、アプリが投票や統治を行うことはありません。

研究記録と証拠の整合性検証
・メモ、「ファイル」から読み込んだファイル、保存した結果を端末内に保管します。各項目は SHA-256 を保持し、「整合性を検証」で再計算して不一致を示します。記録は PDF または JSON で共有シートから書き出せます。
・Face ID／パスコードによるロック（任意）。すべてのデータをいつでも削除できます。

任意の自己運用サーバー
・CSCS ウェブ版をご自身で運用している場合、そのサーバーが報告する状態を表示し、そのアカウントでサインインできます。公開の CSCS サーバーは運用しておらず、アプリが稼働中と表示することもありません。

CSCS が決して行わないこと
名称は研究対象の理論を指します。本アプリは誰の信用スコアも算出せず、人物をランク付けせず、犯罪を予測せず、誰も排除・処罰しません。与信審査、融資、金融保証、決済、不動産仲介、法律サービス、雇用判断は提供しません。シミュレーションの数値は合成モデルによるもので、制度が実社会で機能することを示すものではありません。AI もサーバーも不要で、データを収集しません。

## What's new (1.0)

- en: First release.
- ja: 初回リリース。

## Screenshots (captured from the running app; nothing drawn or mocked up)

Every set shows the same screens in the same order. Captured on the iOS 26.3.1 simulator from build 1.0 (1)
after the last text changes (procedure: `ios/README.md`, "Screenshots").

| Set (App Store Connect slot) | Folder | Pixels |
|---|---|---|
| iPhone 6.9" (required) | `screenshots/iphone-6.9/{en,ja}/` | 1320 × 2868 |
| iPhone 6.3" (optional) | `screenshots/iphone-6.3/{en,ja}/` | 1206 × 2622 |
| iPad 13" (required for iPad) | `screenshots/ipad-13/{en,ja}/` | 2064 × 2752 |

| # | Screen | Feature |
|---|---|---|
| 01 | Research list | Institutional Simulation (all groups) |
| 02 | Recourse panel 2 result | Institutional Simulation |
| 03 | RSRS scheduler comparison result | Research Operational-Shape Redistribution System |
| 04 | MSOI atlas | MSOI Atlas |
| 05 | WDT Study I beside the printed table | WDT / RDT / CDT |
| 06 | Joint-governance gates check | Institutional Governance (research check) |
| 07 | Record with integrity verified | Research Records · Evidence Integrity Verification |
| 08 | Settings: what the app never does | Scope and prohibitions |
