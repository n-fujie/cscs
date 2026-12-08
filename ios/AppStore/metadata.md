# CSCS — App Store metadata (version 1.0, draft for the operator)

Everything below describes only what the 1.0 build does. Nothing here may be submitted until the operator has
filled the operator, contact and URL fields and approved submission (see `ios/README.md`, "Release gate").

## App information

| Field | English | 日本語 |
|---|---|---|
| Name (≤30) | CSCS Institutional Research | CSCS 制度研究 |
| Subtitle (≤30) | Offline theory simulations | オフラインの理論シミュレーション |
| Primary category | Education | 教育 |
| Secondary category | Reference | 辞書／辞典／その他 |
| Price | Free | 無料 |
| Devices | iPhone, iPad (iOS 17 or later) | iPhone・iPad（iOS 17 以降） |
| Bundle ID | com.platodesignlab.cscs (provisional; confirm with the operator) | 同左 |
| Support URL | **[operator to provide]** | **［運営者が記入］** |
| Privacy policy URL | **[operator to provide; text in CSCS/Resources/privacy.en.txt]** | **［運営者が記入。本文は privacy.ja.txt］** |
| Copyright | **[operator to provide]** | **［運営者が記入］** |

Name note: the app's display name is the official short name "CSCS". The store name adds "Institutional
Research" because the bare acronym may already be registered by another developer and because the expansion
"Credit Score Communism System" could otherwise be read as a credit-scoring product (Guideline 5.1.1(ix)).
The expansion is stated in the description together with the statement that the app scores no one.

## Keywords (≤100 bytes per locale)

- en: `institution,simulation,governance,research,theory,recourse,constitution,monograph,offline,SHA-256`
- ja: `制度,シミュレーション,研究,統治,理論,救済,憲法,モノグラフ,オフライン,記録`

## Promotional text

- en: Run the CSCS monograph's institutional models on your device — no account, no server, no data collected.
- ja: CSCS モノグラフの制度モデルを端末上で実行。アカウント・サーバー不要、データ収集なし。

## Description (en)

CSCS is a research tool for the seven-book CSCS monograph and its supplement, Recourse After Approval. It runs
the theory's models and rule checks on your iPhone or iPad, offline.

Research mode
• Books I–VII, IROS and Recourse After Approval: 25 models, reference tables and rule checks, including RCS
  mechanism comparison, WDT (Study I, compared with the printed table), RSRS scheduling and accounting, the
  MS0–MS10 atlas, the non-conversion constitution, RDT/WDT/CDT thresholds, the time dividend, joint governance
  gates, institutional expiry, IROS findings and succession, and both Recourse panels.
• Every input is editable and every result is shown in full, with its source section and engine version.
• Some studies are independent reimplementations rather than exact reproductions; the built-in registry says
  which, and results are not adjusted to match printed tables.

Research records
• Keep notes, files from the Files app and saved results on this device.
• Each item keeps its SHA-256; "Verify integrity" recomputes it and shows any mismatch.
• Export a record as PDF or JSON through the Share Sheet.
• Optional Face ID / passcode lock. Delete all data at any time.

Optional server
• If you run the CSCS web build yourself, the app can show that server's reported status and sign in to an
  existing account. No public CSCS server is operated; the app never shows one as running.

What CSCS never does
CSCS stands for Credit Score Communism System, the name of the theory under study. The app computes no
credit score for anyone, ranks no one, predicts no crime and excludes or punishes no one. Every result is a
research simulation, not an institutional decision. It offers no financial guarantee, payment, lending,
real-estate brokerage, legal service, or employment or credit screening. The app collects no data.

## 説明（日本語）

CSCS は、全7巻の CSCS モノグラフとその補遺『承認後の救済（Recourse After Approval）』のための研究ツールです。理論のモデルと規則の検査を、iPhone・iPad 上でオフラインに実行します。

研究モード
・第I巻〜第VII巻、IROS、承認後の救済：25 のモデル・参照表・規則検査（RCS 機構比較、WDT〔Study I を原本の表と並べて表示〕、RSRS のスケジューリングと会計、MS0–MS10 アトラス、非転換憲法、RDT/WDT/CDT 閾値、時間配当、共同統治ゲート、制度の失効、IROS の所見と継承、救済パネル1・2）。
・入力はすべて編集でき、結果は出典の節とエンジン版とともにすべて表示します。
・一部の研究は完全な再現ではなく独立した再実装です。どれがそうかは内蔵のレジストリに示し、原本の表に合わせた調整は行いません。

研究記録
・メモ、「ファイル」から読み込んだファイル、保存した結果を端末内に保管します。
・各項目は SHA-256 を保持し、「整合性を検証」で再計算して不一致を示します。
・記録を PDF または JSON で共有シートから書き出せます。
・Face ID／パスコードによるロック（任意）。すべてのデータをいつでも削除できます。

任意のサーバー
・CSCS ウェブ版をご自身で運用している場合、そのサーバーが報告する状態を表示し、既存のアカウントでサインインできます。公開の CSCS サーバーは運用しておらず、アプリが稼働中と表示することもありません。

CSCS が決して行わないこと
CSCS は Credit Score Communism System の略で、研究対象である理論の名称です。本アプリは誰の信用スコアも算出せず、人物をランク付けせず、犯罪を予測せず、誰も排除・処罰しません。すべての結果は研究用シミュレーションであり、制度上の決定ではありません。金融保証、決済、貸付、不動産仲介、法律サービス、雇用・与信審査は提供しません。本アプリはデータを収集しません。

## What's new (1.0)

- en: First release.
- ja: 初回リリース。

## Screenshots (taken from the running app on the iOS 26.3 simulator)

| Set | Files | Size |
|---|---|---|
| iPhone 6.9" (required) | `screenshots/iphone-6.9/{en,ja}/01-research.png` | 1320×2868 |
| iPhone 6.3" | `screenshots/iphone-6.3/en/01–05`, `screenshots/iphone-6.3/ja/01–03` | 1206×2622 |
| iPad 13" (required for iPad) | `screenshots/ipad-13/{en,ja}/01-research.png` | 2064×2752 |

The 6.9" and iPad sets have one screen each so far; before submission capture the same five screens on those
devices (procedure in `ios/README.md`). All screenshots show the app as it runs; nothing is mocked up.
