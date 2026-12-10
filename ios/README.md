# CSCS for iPhone and iPad

A native SwiftUI app (iOS 17+, iPhone and iPad, English and Japanese) for the CSCS monograph's research mode.
It runs offline without any server, database, Ollama or AI. The web build in `../access` is unchanged and remains
the full service.

## Why SwiftUI + bundled engine (and not Capacitor or a web view)

| Option | Verdict |
|---|---|
| WKWebView / wrapper of the web build | Rejected. Needs the Next.js + PostgreSQL server; offline impossible; risks Guideline 4.2 ("repackaged website"). |
| Capacitor / Ionic | Would reuse the React UI, but that UI is server-rendered (App Router, server actions, database). A static export would need most screens rewritten anyway, and native features (Files, Keychain, Face ID, data protection) become plugins. |
| React Native / Flutter | A second UI stack to maintain alongside the web one, with no reuse of the server-side code. |
| **SwiftUI + JavaScriptCore (chosen)** | Native UI, Files / Share Sheet / Keychain / LocalAuthentication / SwiftData directly. The theory code is **not re-written**: the pure TypeScript modules in `access/src/lib` are bundled unchanged by esbuild (`Engine/entry.ts` → `CSCS/Resources/CSCSEngine.js`, ~188 KB) and run in JavaScriptCore on a background queue. The web and the app compute with the same code. |

## Layout

```
ios/
  project.yml              XcodeGen spec (targets CSCS, CSCSTests, CSCSUITests)
  Package.swift            SwiftPM mirror for running the unit tests on macOS (see "Testing")
  Engine/entry.ts          op table over access/src/lib; person-decision guard
  Engine/build.mjs         esbuild → CSCS/Resources/CSCSEngine.js
  Engine/check-presets.mjs runs every Modules.json preset in Node
  Engine/stress.mjs        bounds, malformed input, seeds, memory; writes the Node↔JSC parity fixture
  Engine/tsconfig.json     type check of entry.ts: (cd access && npx tsc -p ../ios/Engine/tsconfig.json)
  Config/                  Signing.xcconfig (committed) + Local.xcconfig (team ID, not committed)
  CSCS/App                 app entry, tabs, research banner
  CSCS/Engine              JSContext wrapper, module catalogue, JSON values
  CSCS/Research            module list, run screen, JSON tree, share
  CSCS/Records             SwiftData records, files + SHA-256, PDF / JSON export
  CSCS/Connection          optional self-hosted server status and sign-in
  CSCS/Settings            app lock, delete all, policies, "never does" list
  CSCS/Resources           Modules.json, engine bundle, strings (en/ja), privacy manifest, policies, assets
  CSCSTests, CSCSUITests   unit and UI tests
  AppStore/                metadata.md, review.md, screenshots/, take-screenshots.sh,
                           site-pages.mjs (writes /app/support|privacy|terms on the official site)
```

## What the app contains

- **Research mode** — 25 modules in 10 groups (Books I–VII, IROS, Recourse After Approval, reference): RCS
  simulation, integrated comparison, WDT Study I, RSRS schedules / accounting / comparison, MS0–MS10 atlas and
  relation check, non-conversion constitution (conversion, thresholds, RDT×CDT, time dividend, joint-governance
  gates, institutional expiry), IROS findings and migration gate, Recourse panels 1 and 2 and the six-case table,
  reserve-model simulation (no money), Book IV Study A. Inputs are editable JSON; results show source section,
  engine version, reproduction class and SHA-256. Every screen carries "Research simulation. Not an institutional
  decision, and never a decision about a person."
- **Guard** — every result passes `assertNoPersonDecision` (no person score, rank, prediction, exclusion,
  punishment). Exactly two aggregate fields are exempt and listed in `meta`: `wdt.compute.terminate`
  (production-strategy NPV) and `integration.compare.workerDiscards` (a count).
- **Records** — SwiftData store (protection: until first unlock); attachments with `FileProtectionType.complete`,
  excluded from backup; SHA-256 computed while importing; integrity check; PDF (A4) and JSON
  (`cscs-research-record/1`) export through the Share Sheet; Files import.
- **Security** — optional Face ID / passcode lock; Keychain stores only a session token
  (`AfterFirstUnlockThisDeviceOnly`); delete-all removes records, files, token and server address.
- **Connection (optional)** — shows only what a self-hosted CSCS web server reports at `/api/v1/health`. No public
  server exists and the app never claims one. `http` is accepted only for local addresses. The tab explains that
  `localhost` on an iPhone is the phone itself, not the Mac: use the Mac's LAN address.
- **Not in the app** — AI (the web build's assistant needs Ollama on the same machine), collaboration, posting,
  federation, governance votes (shown as "not available in this app version"); finance, payment, lending,
  real-estate, legal, employment / credit screening and criminal-risk features (legally stopped; absent from the
  binary, not hidden; nothing can be enabled remotely).

## Build

Requirements: macOS with Xcode 26 (iOS 26 SDK — required for App Store uploads since 28 Apr 2026; Xcode 27 /
iOS 27 SDK from April 2027), Node 24, XcodeGen (`brew install xcodegen`).

```bash
cd access && npm ci && cd ..          # dependencies of the theory modules
node ios/Engine/build.mjs             # bundle the engine
node ios/Engine/check-presets.mjs     # every preset in Node (25 / 25 must pass)
node ios/Engine/stress.mjs            # bounds, malformed input, seeds, memory (add --fixture after engine changes)
cd ios && xcodegen generate           # produces CSCS.xcodeproj
xcodebuild -project CSCS.xcodeproj -scheme CSCS -destination 'platform=iOS Simulator,name=iPhone 17 Pro' build
```

The build fails early if `CSCSEngine.js` is missing (pre-build script). After any change in `access/src/lib` or
`Engine/entry.ts`: rebuild the engine, run `stress.mjs --fixture`, then `swift test` (the parity test compares
JavaScriptCore with the new fixture).

### Release settings (checked 2026-12-09 on an unsigned `xcodebuild archive`, generic iOS device)

| Item | Value |
|---|---|
| Bundle ID | `com.platodesignlab.cscs` (from `CSCS_BUNDLE_ID` in `Config/Signing.xcconfig`) |
| Version / build | `MARKETING_VERSION` 1.0.0 / `CURRENT_PROJECT_VERSION` 1 (raise the build for every upload) |
| SDK / minimum | iOS 26.2 SDK / iOS 17.0; arm64; iPhone and iPad (`TARGETED_DEVICE_FAMILY` 1,2), all iPad orientations |
| Size | app bundle 996 KB |
| Usage descriptions | Face ID (`NSFaceIDUsageDescription`), local network (`NSLocalNetworkUsageDescription`), en and ja (`InfoPlist.strings`) |
| Privacy manifest | `PrivacyInfo.xcprivacy`: tracking false, no tracking domains, no collected data, UserDefaults CA92.1 |
| Encryption | `ITSAppUsesNonExemptEncryption` NO (system crypto only) |
| ATS | HTTPS required; `NSAllowsLocalNetworking` only |
| Entitlements | none (no iCloud, push, keychain groups or capabilities that need a paid team) |
| Debug-only code | `CSCS/App/Screenshots.swift` and the `-shot` route are inside `#if DEBUG` and absent from Release |

## Testing

| Suite | How | Status here (2026-12-09) |
|---|---|---|
| Engine presets | `node ios/Engine/check-presets.mjs` | 25 / 25 |
| Engine robustness | `node ios/Engine/stress.mjs` | all checks pass: lower and upper bounds run; out-of-range values, wrong types, malformed JSON, non-finite numbers and inputs over 256 KB are refused with `invalid_input: …` naming the field (no silent clamping, no internal error); same seed reproduces, other seed differs |
| Swift unit + robustness + parity (macOS host) | `cd ios && swift test` | 29 tests: 28 pass, 1 skipped (largest runs; device only). The 22 earlier tests are unchanged except one message assertion (expiry input errors now read `invalid_input: expiry_state_incomplete…`) |
| Node ↔ JavaScriptCore parity | `EngineRobustnessTests.testJavaScriptCoreMatchesNodeNumberForNumber` | 44 / 44 cases byte-identical canonical output (sorted keys, every number), SHA-256 compared with `CSCSTests/Fixtures/engine-parity.json` from Node 24 |
| Unit on simulator | `xcodebuild test -scheme CSCS …` | **not run: environment failure on this Mac** ("test runner hung before establishing connection", DTServiceHub bless failure). The matching 26.2 runtime (~8 GB) does not fit (2 GB free). Kept as unverified; run on a device or another Mac. |
| UI flow (`CSCSUITests/FlowTests.swift`) | same | written, not run, same reason |
| Device performance (`DevicePerformanceTests`) | see "Physical device" | written; needs a device |
| Web regression | `cd access && npx tsc --noEmit -p . && npx vitest run` | 593 passed, 9 skipped. The 9 are the live local-AI suite, skipped unless `LIVE_AI=1`; run separately with `npm run test:live` on 2026-12-09: 9 / 9 passed |

### Engine limits (the app has no request-schema layer, so `Engine/entry.ts` applies them)

`recourse.panel1` seeds 1–16 · `recourse.panel2` seeds 1–8, profiles from the eight named ones, no repeats ·
`integration.compare` seeds 1–16 · `rsrs.compare` seed 1–1,000,000 · `rcs.simulate` only known parameters,
1–12 distinct seeds, researchers 20–400, periods 4–36, groups 1–12 · `wdt.compute` a/weights in [0,1], decay and
renewal in [0,1] · lists ≤ 200–1,000 items · input ≤ 256 KB · results with a non-finite number are refused rather
than silently turned into `null` · `msoi.relation` kind and status must be named values (the old `enabling`
preset was not one and was corrected to `causal_contribution`).

### Time and memory without JIT (iOS gives apps no JIT)

Measured on this M1 Mac with JavaScriptCore in interpreter mode (`jsc --useJIT=false`) and in the host test
process. **These are not device measurements.** An A-series iPhone may be slower or faster.

| Run | Host JSContext | `jsc --useJIT=false` | peak RSS (jsc) |
|---|---|---|---|
| `rcs.simulate` preset (3 seeds) | 6.7 s | 6.3 s | — |
| `recourse.panel2` preset | 3.0 s | 2.0 s | — |
| `rcs.simulate` largest allowed (12 seeds × 400 × 36) | 43.2 s | — | — |
| `rcs.simulate` 12 × 800 × 48 (now refused) | — | 138 s | 45 MB |
| `recourse.panel2` largest (8 seeds × 8 profiles) | 74.1 s | 66.3 s | 45 MB |
| `recourse.panel1` 16 seeds | 17.9 s | 13.3 s | — |
| `integration.compare` 16 seeds | 4.9 s | 5.0 s | — |

Process footprint readings in the host test (5–12 MB) are low against jsc's 45 MB RSS; use Xcode's memory gauge
on a device for the real figure. Long runs can be stopped: **Stop** discards the result (it is never shown or
saved). JavaScriptCore has no public way to interrupt a script, so the discarded computation runs to its bounded
end. Until it has returned, the engine is shown as busy ("Stopped … still running on the engine … N s since Stop"),
never as stopped, and every new run — of any module, and the Settings engine check — is refused (`engine_busy`;
the Run buttons are disabled), so a discarded and a new computation never queue up or run side by side. When the
engine has returned, the screen says it is free. State: `EngineActivity` in CSCS/Engine/Engine.swift; test:
`EngineRobustnessTests.testStoppedRunHoldsEngineAndRefusesDuplicates`.

### Simulator verification (iPhone 17 Pro / Pro Max, iPad Pro 13-inch (M5), iOS 26.3.1 — not a physical device)

Done (2026-12-08 and 2026-12-09):
- launch in English and Japanese; reference op (0.21 s); Recourse panel 2 (1.88 s, violations [], 704 records);
- save to record; background → resume keeps state;
- integrity check matches, then reports a mismatch after one byte is appended to the stored file;
- terminate → relaunch keeps the record;
- connection to an unreachable address → "Not reachable"; to the local web build → reachable, database ok, AI
  off, plus the "not a production service" note;
- delete all → 0 attachments, 0 rows; iPad layout;
- all eight screenshot screens on three devices in two languages.

## Physical device

No iPhone or iPad was connected during development (`xcrun devicectl list devices`: none; checked again 2026-12-10), so **nothing has been
verified on a device**.

### Installing a development build (no paid enrolment needed)

Once steps 1–4 below are done, `ios/device-check.sh` finds the connected device, builds, installs and launches
the Debug app; `ios/device-check.sh perf` also runs the performance and robustness tests on it and saves the
`PERF` lines (time, footprint, iOS thermal state) to an uncommitted `ios/device-perf-*.txt`.

1. Xcode › Settings › Accounts › add an Apple ID. A free "Personal Team" is created.
2. `cp ios/Config/Local.xcconfig.example ios/Config/Local.xcconfig` and set `DEVELOPMENT_TEAM` to that team's ID.
   If Xcode says the bundle ID is unavailable to a Personal Team, also set
   `CSCS_BUNDLE_ID = com.platodesignlab.cscs.dev.<you>` (device testing only).
3. `cd ios && xcodegen generate`, connect the iPhone by cable, unlock it, and trust the Mac.
4. On the iPhone: Settings › Privacy & Security › Developer Mode › on (restart).
5. Xcode: scheme CSCS, choose the iPhone, Run. Then on the iPhone: Settings › General › VPN & Device Management
   › trust the developer. Personal Team builds expire after 7 days.
6. Measurements: `xcodebuild test -project CSCS.xcodeproj -scheme CSCS -destination 'platform=iOS,name=<iPhone>'
   -only-testing:CSCSTests/DevicePerformanceTests` prints `PERF …` lines (time and footprint, largest runs
   included). Copy them into access/docs/TEST_RESULTS.md. Also run the whole `CSCSTests` and `CSCSUITests` there.

### Device checklist (record the result of each item, with device model and iOS version)

| # | Area | Steps | Expected |
|---|---|---|---|
| 1 | Install / launch | Fresh install, first launch in English, then switch iPhone language to Japanese | Research list appears; all UI in the chosen language |
| 2 | Offline | Airplane mode on; run Panel 2, RSRS, WDT Study I, MSOI atlas, Joint governance gates | All run; no network prompt |
| 3 | Speed, Stop, no duplicates | `device-check.sh perf`; then in the app: RCS with `{"config":{"seeds":[1,2,3,4,5,6],"researchers":200,"periods":24}}`, Stop after 2 s; try Run there and in another module; open Settings | JSC times recorded; after Stop the screen says the discarded run is still computing (seconds counting), Run is disabled everywhere, Settings shows "Busy"; when it ends, "engine is free" and Run works |
| 4 | Memory, heat | Xcode memory gauge during item 3; thermal state from the PERF lines; feel the back after the largest runs | Peak footprint and thermal state recorded; no termination; no "serious"/"critical" |
| 5 | Face ID | Settings › lock on; background the app; return | Face ID prompt; cancel keeps the lock; passcode fallback works |
| 6 | Files import | Records › record › Import from Files: a PDF from iCloud Drive and one from On My iPhone | Items added with SHA-256; Verify integrity: all match |
| 7 | Share / export | Export PDF to Files; Export JSON via AirDrop or Mail draft (do not send) | Files open; PDF readable |
| 8 | Data protection | Lock the device with the app in background, then return | Records readable after unlock; nothing lost |
| 9 | Restart / resume | Background during a heavy run and return after 30 s; force-quit and relaunch; reboot the device | The run completes or is shown as running, never as a result that was not computed; records persist |
| 10 | Server: none | Connection tab without an address | "No server configured"; no claim of a running server |
| 11 | Server: LAN | Start the web build on the Mac; enter the Mac's LAN address and port (not localhost) | Local-network prompt once; then "Reachable" with the server's reported state |
| 12 | Server: cut | Stop the web server; Refresh | "Not reachable"; session "not checked" |
| 13 | Sign-in | Sign in with a test account on that server; relaunch | Signed in; only the token in the Keychain |
| 14 | Auth expiry | Expire the session on the server (sign out elsewhere); Refresh | Session shown as expired; token removed |
| 15 | Delete all | Settings › Delete all; reopen Records and Connection | No records, no server address, signed out |
| 16 | Accessibility | VoiceOver through Research and a result; Dynamic Type at the largest size | All controls labelled; result readable; nothing clipped |
| 17 | iPad | Items 2, 6, 15 on an iPad; Split View and rotation | Layout adapts; no clipped content |

## Screenshots

`ios/AppStore/take-screenshots.sh [set] [lang]` builds the Debug app, boots each simulator, sets a clean status
bar, and launches the real app once per screen with `-resetData -uiTestingInMemory -shot <name>`. Result screens
run the real engine on the module's own example input; the record screen is filled by running Panel 2 and saving
it with a short note, then "Verify integrity" is applied. Nothing is drawn in. List of screens: `AppStore/metadata.md`.

## Signing, TestFlight and submission (operator only, after final approval)

Nothing below has been done. Paid enrolment, distribution certificates, upload and submission require the
operator's approval.

1. Enrol in the Apple Developer Program as an individual or an organization (see the name and 5.1.1(ix) notes in
   `AppStore/review.md`). Organization enrolment needs a D-U-N-S number for a legal entity; do not enrol
   P/A Institute as an organization unless it is one.
2. Put the team ID in `Config/Local.xcconfig` (or Xcode's Signing tab), keep `CSCS_BUNDLE_ID`
   `com.platodesignlab.cscs` unless the operator chooses another, `xcodegen generate`.
3. App Store Connect › Apps › New App. Enter the fields listed below.
4. Xcode › Product › Archive (scheme CSCS, Any iOS Device) › Distribute App › App Store Connect › Upload.
   Automatic signing creates the distribution certificate and profile.
5. TestFlight: internal testers. Run the device checklist above on an iPhone and an iPad.
6. Fill in metadata, privacy, age rating and review notes. Upload screenshots. Submit.

### What the operator enters in App Store Connect

| Where | Item | Source |
|---|---|---|
| New App | Platform iOS; name; primary language English (U.S. or U.K.); bundle ID; SKU; user access | metadata.md |
| App Information | Name (recommended "CSCS: Institutional Research"); subtitle (en, ja); categories Education / Productivity; content rights (no third-party content); age rating questionnaire including the social-media question (No) | metadata.md, review.md |
| App Information | Privacy policy URL (en, ja) | `https://cscs.painstitute.io/app/privacy/` after the site is deployed |
| Pricing and Availability | Free; countries; EU trader status (DSA) if offered in the EU | operator decision |
| App Privacy | "Data Not Collected"; privacy policy URL | review.md |
| Version 1.0 | Screenshots (6.9", 13" iPad; 6.3" optional), promotional text, description, keywords, support URL, marketing URL, copyright | metadata.md, screenshots/ |
| Version 1.0 | App Review information: contact name, phone, email; notes; no sign-in required | review.md |
| Version 1.0 | Build (from upload); export compliance answered by `ITSAppUsesNonExemptEncryption` | — |
| Agreements | Free apps need no paid-apps agreement; the Apple Developer Program License Agreement must be accepted by the account holder | operator |

## Release gate (blockers before submission)

- Support email, seller name and legal form, and review contact must be entered by the operator. Placeholders are
  marked in `CSCS/Resources/privacy.*.txt`, `terms.*.txt`, `/app/*` site pages and `AppStore/*.md`. Nothing is
  invented here.
- The site pages `/app/support/`, `/app/privacy/`, `/app/terms/` exist in the repository but are **not deployed**.
  Deploying the site needs approval.
- Name: "CSCS" is a US registered mark of the NSCA (reg. 2290968) and the UK Construction Skills Certification
  Scheme's brand. Recommended store name "CSCS: Institutional Research"; see metadata.md. "Credit Score" in the full name may draw 5.1.1(ix) questions; the review notes answer
  them.
- Physical-device pass (checklist above) and device performance figures.
- XCTest on a simulator or device (blocked on this Mac).
