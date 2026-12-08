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
  CSCS/App                 app entry, tabs, research banner
  CSCS/Engine              JSContext wrapper, module catalogue, JSON values
  CSCS/Research            module list, run screen, JSON tree, share
  CSCS/Records             SwiftData records, files + SHA-256, PDF / JSON export
  CSCS/Connection          optional self-hosted server status and sign-in
  CSCS/Settings            app lock, delete all, policies, "never does" list
  CSCS/Resources           Modules.json, engine bundle, strings (en/ja), privacy manifest, policies, assets
  CSCSTests, CSCSUITests   unit and UI tests
  AppStore/                metadata.md, review.md, screenshots/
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

Requirements: macOS with Xcode 26 (iOS 26 SDK — required for App Store uploads), Node 24, XcodeGen
(`brew install xcodegen`).

```bash
cd access && npm ci && cd ..          # dependencies of the theory modules
node ios/Engine/build.mjs             # bundle the engine
node ios/Engine/check-presets.mjs     # run every preset in Node (25 / 25 must pass)
cd ios && xcodegen generate           # produces CSCS.xcodeproj
xcodebuild -project CSCS.xcodeproj -scheme CSCS -destination 'platform=iOS Simulator,name=iPhone 17 Pro' build
```

The build fails early if `CSCSEngine.js` is missing (pre-build script). Rebuild the engine whenever
`access/src/lib` changes.

## Testing

| Suite | How | Status here |
|---|---|---|
| Unit (engine, records, server) | `cd ios && swift test` (SwiftPM, macOS host) | 22 / 22 pass |
| Unit on simulator | `xcodebuild test -scheme CSCS …` | **blocked by this Mac's environment**: "test runner hung before establishing connection" (DTServiceHub bless failure). Installing the matching 26.2 runtime (~8 GB) did not fit on disk. Run on another Mac or in CI. |
| UI flow (`CSCSUITests/FlowTests.swift`) | same | written, not run here for the same reason |
| Web regression | `cd access && npx tsc --noEmit -p . && npx vitest run` | 593 passed, 9 skipped (unchanged) |

macOS JavaScriptCore has JIT; on a device it does not, so device timings will be slower than the host tests.

### Manual verification (iPhone 17 Pro and iPad 13" simulators, iOS 26.3.1 — not a physical device)

Done: launch in English and Japanese; reference op (0.21 s); Recourse panel 2 (1.88 s, violations [], 704
records); save to record; background → resume keeps state; integrity check matches, then reports a mismatch
after one byte is appended to the stored file; terminate → relaunch keeps the record; connection to an
unreachable address → "Not reachable"; connection to the local web build → reachable, database ok, AI off, plus
the "not a production service" note; delete all → 0 attachments, 0 rows; iPad layout.

**Not verified:** physical iPhone / iPad (none available); Face ID unlock (simulator enrolment not exercised);
sign-in against a real server (covered by stubbed tests: success keeps only the token, 401 on `/auth/me` clears
it); Files import through the system picker (import function unit-tested); performance without JIT.

## Signing and TestFlight (operator only, after final approval)

Nothing below has been done. Paid enrolment, certificates, upload and submission require the operator's approval.

1. Enrol in the Apple Developer Program (individual or organization — see "Release gate" about the name).
2. In `project.yml` set `DEVELOPMENT_TEAM` and, if needed, change `PRODUCT_BUNDLE_IDENTIFIER`; run
   `xcodegen generate`.
3. In App Store Connect create the app (bundle ID, primary language English, Japanese localization).
4. Xcode → Product → Archive (scheme CSCS, "Any iOS Device") → Distribute App → App Store Connect → Upload.
   Automatic signing creates the distribution certificate and profile.
5. TestFlight: add internal testers; run the manual checklist above on a physical iPhone and iPad, including
   Face ID, Files import, PDF share and performance of Recourse panel 2 and RCS.
6. Fill metadata from `AppStore/metadata.md`, privacy and age rating from `AppStore/review.md`, upload screenshots,
   submit for review.

## Release gate (blockers before submission)

- Operator name, contact and support details: placeholders in `CSCS/Resources/privacy.*.txt`, `terms.*.txt`,
  `AppStore/metadata.md` and `review.md` must be filled by the operator. Nothing is invented here.
- Privacy policy and support pages must be hosted at public URLs (none exists yet).
- Name: "Credit Score Communism System" may be read as a credit/financial product (5.1.1(ix)); the description
  and review notes state that no score is computed. Decide whether to submit as an organization.
- Screenshots: 6.9" iPhone and 13" iPad sets have one screen each; capture the full set. Retake the 6.3" English
  connection and records screens (taken before two text fixes).
- Physical-device test pass (TestFlight).
