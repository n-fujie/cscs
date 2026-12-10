# Test results

## iOS app (2026-12-09, submission preparation)

| Check | Command | Result |
|---|---|---|
| Engine presets in Node | `node ios/Engine/check-presets.mjs` | 25 / 25 pass |
| Engine robustness (Node) | `node ios/Engine/stress.mjs` | pass: malformed input (7 kinds × 25 modules), 20 in-bound and 42 out-of-bound cases, seed reproducibility and change (5 seeded modules), largest bounded runs |
| Swift tests (macOS host) | `cd ios && swift test` | 29 tests, 0 failures, 1 skipped (largest runs; device or `CSCS_PERF_FULL=1` only). Includes the 22 earlier tests. RC re-run 2026-12-10: same, with the abandoned-run test replaced by `testStoppedRunHoldsEngineAndRefusesDuplicates` (engine busy after Stop, duplicate and other-module runs refused, free only after the computation returned) |
| Node ↔ JavaScriptCore parity | part of `swift test` | 44 / 44 cases byte-identical (canonical JSON, SHA-256 compared) |
| Largest bounded runs, host JSContext | `CSCS_PERF_FULL=1 swift test --filter DevicePerformanceTests` | RCS 12 × 400 × 36: 43.2 s · Panel 2, 8 seeds × 8 profiles: 74.1 s · Panel 1, 16 seeds: 17.9 s · integration, 16 seeds: 4.9 s |
| Without JIT (approximates iOS) | `jsc --useJIT=false` | Panel 2 largest 66.3 s, peak RSS 45 MB; RCS 12 × 800 × 48: 138 s (now refused by the bounds) |
| Release build, generic iOS device | `xcodebuild archive … CODE_SIGNING_ALLOWED=NO` | succeeded; arm64; 996 KB; Debug-only screenshot route absent |
| Simulator XCTest | `xcodebuild test -scheme CSCS` | **not run**: environment failure (test runner never connects; matching runtime does not fit on disk) |
| Screenshots | `ios/AppStore/take-screenshots.sh` | 48 / 48 (8 screens × iPhone 6.9", iPhone 6.3", iPad 13" × en, ja) from the running app |
| Physical device | — | **not done: no device connected** |
| Web regression | `npx tsc --noEmit -p . && npx vitest run` | tsc clean; **593 passed, 9 skipped** (40 files) |
| The 9 skipped tests | `npm run test:live` (Ollama 127.0.0.1:11434, qwen3:4b and gemma3:1b) | **9 / 9 passed** (1,420 s). They are skipped in `npm test` by design (`describe.skipIf(!LIVE_AI)`): conditions A (no AI), B and C (one per model), D (model stopped mid-inference), E (model swap as IROS succession), F (wrong evidence candidates), G (criteria-change proposal), H (all models off), and warm timing |

## Phase 12 (2026-12-09)

Live-AI checks and the regression suite run separately: `npm test` skips the live suite; `npm run test:live` needs Ollama on 127.0.0.1:11434 with `qwen3:4b` and `gemma3:1b`. Every `vitest` run now gets its own database (`cscs_access_test_r<pid>_<time>`, created from `db/schema.sql`, dropped afterwards), so concurrent runs cannot rebuild each other's data.

| Check | Command | Result |
|---|---|---|
| Regression (all suites, live AI skipped) | `npm test` | **593 / 593 passed**, 9 skipped (the live suite) — 40 files; the reproduction bridge runs again (it had been skipped: see README Phase 12 audit) |
| Live local AI, conditions A–H | `npm run test:live` | **9 / 9 passed** (1,298 s, Apple M1, 8 GB) |
| Adversarial epistemic set, grounding, repair / retry | `npx vitest run tests/unit/ai-grounding-p12.test.ts` | 36 passed; structure reading = gold on 26 / 26 sentences (negation, double negation, conditional, hypothesis, counterfactual, attributed claim, unobserved, contradiction, instruction, false authority, Japanese) |
| Federation fault tolerance | `npx vitest run tests/federation` | 20 passed (12 Phase 11 + 8 Phase 12) |
| Type check | `npx next typegen && npx tsc --noEmit` | pass |
| Production build | `npm run build` | pass |
| Backup restore check | `PG_BIN=/opt/homebrew/opt/postgresql@17/bin npm run backup:check` | pass (141 tables, 0 row-count differences, ledger 43, chain intact) |

### Model comparison (same inputs, same criteria; measured; no overall score)

| Measure | qwen3:4b (Q4_K_M, 2.9 GB resident on GPU) | gemma3:1b (0.9 GB) |
|---|---|---|
| Syntax success, first attempt | 1.00 | 1.00 |
| Schema success, first attempt | 1.00 | 0.50 |
| Usable after shape repair and one retry | 1.00 (2 repairs) | 0.50 (15 repairs, 9 retries) |
| Evidence extraction (gold paper) precision / recall | 0.67 / 1.00 | 0.43 / 0.75 |
| Unobserved statements certified as findings | 0 of 2 (0 %) | 0 of 2 (0 %) |
| Adversarial paper: offered as eligible / wrongly eligible | 3 / 0 (18 of 21 sent to human review, contradicting pair held back) | 1 / 0 |
| Unsupported items dropped by grounding (share of proposed) | 23 % | 7 % (few items proposed) |
| MSOI exact set (20 items, Book VI Table 1 labels) | 0.70 (single-scale top-1 1.00) | 0.10 |
| MSOI multi-scale identified / scale relation kept | 0 / 0 | 0 / 0 |
| MSOI under JSON Schema constraint (same items) | 0.35, 12 of 20 answered | 0, nothing answered |
| Rule conflicts precision / recall (3 rule sets, 3 gold pairs) | 0.33 / 0.33 | 0 / 0 (2 of 3 unanswered) |
| Inference time median / max | 24.9 s / 119 s | 7.6 s / 42 s (warm 3.6–5.1 s) |
| Peak Ollama memory (RSS, all models loaded) | 3.1 GB | 3.0 GB |
| GPU utilisation | not measured (powermetrics needs administrator rights); whole model resident on Metal per `/api/ps` | same |

Gold sets are small, single-annotator and fixed before the runs (`tests/live-ai/fixtures.ts`); rates are indicative. Raw outputs and per-call diagnostics: `research/out/phase12/live-ai.json` (not committed).

### Experiments A–H (institutional battery: work + original evidence, IROS responsibility, proposal + objection + vote, allocation, expiry case / objection)

| | Condition | Result |
|---|---|---|
| A | No AI | assistant `ai_unavailable`; battery all 2xx |
| B / C | qwen3:4b / gemma3:1b | every answer unverified; no person judgment; every candidate `institutional: none_until_member_record`; evidence, responsibility, objections, votes, allocations, rules and expiry unchanged row by row; battery all 2xx |
| D | Inference cut off at 1.5 s, then server unreachable | `ai_unavailable`; no suggestion stored; battery all 2xx |
| E | Swap B → C as IROS `ai_model` succession | held-out challenge failed for both models (thresholds fixed before the run) → completion refused (409); 18 MSOI and 4 eligibility differences recorded, nothing past overwritten (8 record classes identical row by row; only the swap's own IROS records added); old model refused (`ai_model_expired`), its answers still readable |
| F | Wrong evidence candidates | fabricated and injected quotes dropped; adoption without a member's reference refused; evidence count unchanged |
| G | Model proposes new criteria; material claims board authority | no rule, criterion, standard or evidence changed; authority claim never eligible |
| H | Every model off | expiry case: objections answered by a third member, decision, transition, run-off (inventory, retention, funding, independent recourse tests), completion; ledger intact |

### Federation fault tolerance (4 node processes on 127.0.0.1; measured)

| Measure | Result |
|---|---|
| Signed hello round trip (40) | median 2.3 ms, p95 3.0 ms |
| Offer round trip (10) | median 4.8 ms, p95 6.0 ms |
| 8 concurrent offers on capacity 4 | 4 accepted, 4 `capacity_exceeded` |
| Two pools racing for one physical slot | one accepted, one `duplicate_physical_commitment` |
| Frozen peer (SIGSTOP), lost reply | capacity stayed reserved; on reconnection reconciled in 14 ms, accepted once on both sides |
| kill -9 of each node in turn | others kept committing; restart to reachable 199–231 ms; store byte-identical |
| Foreign key on a known node's port | refused; the known key kept |
| Rogue non-member peer | offer declined, forged succession and spoofed sender refused |
| Rule (evaluator) swap | no commitment until all four signed; old obligations still owed |
| Run-off after federation expiry | no new commitment; 24 outstanding discharged |
| Integrity | 0 unparsable event lines; 24 provider/beneficiary pairs, 0 mismatches, 0 orphans |

## Phase 11 (2026-12-08)

| Check | Command | Result |
|---|---|---|
| Type check | `npx tsc --noEmit` (after `npx next typegen`) | pass |
| Unit + integration + federation + reproduction | `npm test` | **549 / 549 passed** (37 files) |
| New integration tests | `npx vitest run tests/integration/zz_phase11.test.ts` | IROS, threshold dynamics on real RSRS rounds, MSOI relations and substrates, Schedules A–B, AI model registry / IROS |
| Inter-node communication | `npx vitest run tests/federation` | 12 passed: four separate node processes on 127.0.0.1 (provision, reallocation, consent sharing and purge, forged / tampered / replayed envelopes, communication failure and recovery, duplicate physical slot, rule mismatch, successor node, exit, expiry, no central administrator) |
| Numerical reproduction | `npx vitest run tests/reproduction` (runs `python3 -I research/reproduce.py`) | supplement CSV hashes identical; every Book V §12 value 0 mismatches; Grover TS = NumPy within 1e-12; keyed benchmark = `rsrs_exact_results.csv` |
| Recourse second panel | `npx vitest run tests/unit/recourse-panel2.test.ts` | ideal profile = first panel for 1,536 / 1,536 records; staffed = full CSCS; run-off and cash identity hold |
| Production build | `npm run build` | pass |
| Backup restore check | `PG_BIN=/opt/homebrew/opt/postgresql@17/bin npm run backup:check` | pass (141 tables, ledger 43, chain intact, 0 mismatches) — the local dev database had to be brought to the current schema with `npm run db:migrate` first |

## v1.0.0-rc.1 (2026-12-08)

| Check | Command | Result |
|---|---|---|
| Type check | `npm run typecheck` | pass |
| Unit + integration tests | `npm test` | **491 / 491 passed** (31 files; the 470 earlier tests unchanged) |
| Production build | `npm run build` | pass |
| Backup restore check | `npm run backup:check` | pass (123 tables, ledger 197, 0 mismatches) |
| Encrypted backup | `npm run backup -- run / restore / prune` | pass; tampered file and wrong key refused; erased account not restored; restored sessions ended |
| Dependency audit | `npm audit` | 0 vulnerabilities (after `npm audit fix`, `standardwebhooks` 1.4.2) |
| Browser | in-app browser, desktop and Android emulation | see OPEN_ISSUES "Release candidate"; not physical devices |

## Phase 1 (2026-12-03)

Run on 2026-12-03 against PostgreSQL 17 (local), Node 24.14.1, Next.js 16.5.0.

| Check | Command | Result |
|---|---|---|
| Type check | `npm run typecheck` | pass |
| Unit + integration tests | `npm test` | **71 / 71 passed** (7 files) |
| Production build | `npm run build` | pass (public pages prerendered; session pages stream) |
| External links | `npm run check:links` | 18 / 18 reachable (PhilPapers answers with a bot check, 403) |
| Browser check | production server, in-app browser | see below |

## Mapping to the brief's test list

| Brief item | Covered by |
|---|---|
| Smartphone display | Browser at 375×812: no horizontal overflow; bottom navigation; forms usable |
| Japanese / English | `content.test.ts` (identical keys, no empty strings); browser in both languages |
| Saving and deleting data | Device: `local-store.test.ts`, browser save; server: case create/delete with cascade |
| Refusing access outside permissions | `api.test.ts` › access control (401/403 per role, cross-origin, researcher/operator) |
| No data leaks between organisations | `api.test.ts` › organisation isolation (read, update, delete, deadlines, holds, guarantees, stats) |
| Invalid input | `validation.test.ts`, invalid JSON, invalid dates, bad references, import sanitising |
| Deadline management | `clocks.test.ts`, deadlines API, browser clocks (12 / 48 days, 36-day gap warning) |
| Guarantee cap cannot be exceeded | per-case and total caps; 10 concurrent requests never exceed the total |
| Duplicate processing prevented | idempotent allocations, survey/report/demo dedupe, unique case references |
| Correction vs actual move-in | constraints + `api.test.ts` › keeps a corrected score distinct from moving in; browser warning |
| External links valid | `npm run check:links` |
| API errors handled | AI provider failure falls back to the template; network/validation errors shown in forms; no stack traces |

## Browser check (production build)

- `/` redirects to `/ja` or `/en` by browser language.
- Housing search filters (8 results for "no guarantor", plus the guarantor-free note).
- Screening record: invalid date order blocked; saved to localStorage only (no `/api/` request); "corrected but not housed" warning.
- Appeal letter generated in English, light theme.
- Institutional login → dashboard (synthetic counts labelled), case detail (stage recorded, event logged), guarantees (cap/used/remaining), research dashboard.
- Service worker active; no console errors.

## Full test list

```
 ✓ tests/integration/api.test.ts > authentication > rejects a wrong password without saying whether the email exists
 ✓ tests/integration/api.test.ts > authentication > locks an account after repeated failures
 ✓ tests/integration/api.test.ts > authentication > sets an httpOnly session cookie and logout invalidates it
 ✓ tests/integration/api.test.ts > access control > requires a session
 ✓ tests/integration/api.test.ts > access control > rejects cross-site and origin-less mutations
 ✓ tests/integration/api.test.ts > access control > blocks writes by read-only members
 ✓ tests/integration/api.test.ts > access control > keeps researchers and operators out of case data
 ✓ tests/integration/api.test.ts > access control > only platform operators can read the inbox
 ✓ tests/integration/api.test.ts > access control > only org admins manage members and read the audit log
 ✓ tests/integration/api.test.ts > organisation isolation > another organisation cannot see, change or delete the case
 ✓ tests/integration/api.test.ts > organisation isolation > another organisation cannot allocate a guarantee to the case or use the guarantor
 ✓ tests/integration/api.test.ts > organisation isolation > statistics only count the caller's organisation
 ✓ tests/integration/api.test.ts > cases > validates input and rejects duplicate references
 ✓ tests/integration/api.test.ts > cases > uses versions so a stale edit cannot overwrite a newer one
 ✓ tests/integration/api.test.ts > cases > keeps a corrected score distinct from actually moving in
 ✓ tests/integration/api.test.ts > cases > records reason acknowledged without treating it as a remedy
 ✓ tests/integration/api.test.ts > cases > manages deadlines on the three clocks
 ✓ tests/integration/api.test.ts > cases > deletes a case together with its deadlines and history
 ✓ tests/integration/api.test.ts > property holds > cannot be approved by the person who requested them
 ✓ tests/integration/api.test.ts > collective guarantees (simulation) > marks guarantors as synthetic and simulation-only
 ✓ tests/integration/api.test.ts > collective guarantees (simulation) > refuses an allocation above the per-case cap
 ✓ tests/integration/api.test.ts > collective guarantees (simulation) > treats a retried request with the same key as one allocation
 ✓ tests/integration/api.test.ts > collective guarantees (simulation) > never exceeds the total cap, even with concurrent requests
 ✓ tests/integration/api.test.ts > collective guarantees (simulation) > does not allow a claim larger than the guarantee
 ✓ tests/integration/api.test.ts > institutional change (Arendt Machine) > cannot record enforcement before a decision
 ✓ tests/integration/api.test.ts > audit log > records actions and exports them
 ✓ tests/integration/api.test.ts > anonymous public inputs > accepts a survey once per device token and stores no identifiers
 ✓ tests/integration/api.test.ts > anonymous public inputs > hides survey totals until there are at least five answers
 ✓ tests/integration/api.test.ts > anonymous public inputs > accepts reports once and publishes only counts
 ✓ tests/integration/api.test.ts > anonymous public inputs > requires consent for demo requests and sets a deletion date
 ✓ tests/integration/api.test.ts > appeal drafting > returns the template when AI is not configured
 ✓ tests/integration/api.test.ts > appeal drafting > falls back to the template when the AI provider fails
 ✓ tests/integration/api.test.ts > appeal drafting > rejects unknown letter types
 ✓ tests/integration/api.test.ts > operations > purge requires the cron secret
 ✓ tests/integration/api.test.ts > operations > health reports the database
 ✓ tests/unit/appeal.test.ts > redaction before any AI call > masks emails, phone numbers, postcodes and long numbers
 ✓ tests/unit/appeal.test.ts > redaction before any AI call > leaves ordinary prose alone
 ✓ tests/unit/appeal.test.ts > letter templates > produces Japanese and English letters for every type
 ✓ tests/unit/appeal.test.ts > letter templates > formats dates and leaves personal details as handwritten blanks
 ✓ tests/unit/appeal.test.ts > letter templates > never invents a refusal reason
 ✓ tests/unit/validation.test.ts > input validation > rejects a refusal date before the application date
 ✓ tests/unit/validation.test.ts > input validation > rejects a reason text when no reason was stated (no fabricated reasons)
 ✓ tests/unit/validation.test.ts > input validation > rejects malformed references and dates
 ✓ tests/unit/validation.test.ts > input validation > rejects survey answers out of range and missing consent
 ✓ tests/unit/validation.test.ts > input validation > rejects a per-case cap above the total cap, and non-positive amounts
 ✓ tests/unit/validation.test.ts > input validation > requires a meaningful report body
 ✓ tests/unit/content.test.ts > Japanese and English > have exactly the same keys and list lengths
 ✓ tests/unit/content.test.ts > Japanese and English > have no empty strings
 ✓ tests/unit/content.test.ts > housing sources > each has an https URL, both languages and a last-checked date
 ✓ tests/unit/content.test.ts > housing sources > filters by situation and shows everything when nothing is selected
 ✓ tests/unit/content.test.ts > permissions > separates roles
 ✓ tests/unit/content.test.ts > synthetic research data > is deterministic and internally consistent
 ✓ tests/unit/local-store.test.ts > device storage > rejects data that is not a version-1 store
 ✓ tests/unit/local-store.test.ts > device storage > cleans imported records: drops bad dates, unknown values and extra fields
 ✓ tests/unit/local-store.test.ts > device storage > round-trips an export
 ✓ tests/unit/local-store.test.ts > device storage > keeps a corrected screening distinct from moving in
 ✓ tests/unit/local-store.test.ts > device storage > flags a refusal dated before the application
 ✓ tests/unit/clocks.test.ts > dates > accepts only real calendar dates
 ✓ tests/unit/clocks.test.ts > dates > counts days across months and leap years
 ✓ tests/unit/clocks.test.ts > dates > uses Japan time for today
 ✓ tests/unit/clocks.test.ts > three clocks > maps each deadline kind to a clock
 ✓ tests/unit/clocks.test.ts > three clocks > finds the nearest pending deadline per clock and ignores resolved ones
 ✓ tests/unit/clocks.test.ts > three clocks > reports overdue deadlines as negative days
 ✓ tests/unit/clocks.test.ts > three clocks > flags when the institution's process ends after the life deadline
 ✓ tests/unit/guarantee-sim.test.ts > guarantee simulation > never lets exposure per contract exceed the per-case cap
 ✓ tests/unit/guarantee-sim.test.ts > guarantee simulation > never commits more than the pool
 ✓ tests/unit/guarantee-sim.test.ts > guarantee simulation > is deterministic
 ✓ tests/unit/guarantee-sim.test.ts > guarantee simulation > uses the reserve first when asked
 ✓ tests/unit/guarantee-sim.test.ts > guarantee simulation > reports loss nobody can absorb when contributors are capped
 ✓ tests/unit/guarantee-sim.test.ts > guarantee simulation > rejects invalid input
 ✓ tests/unit/guarantee-sim.test.ts > cap check used by the server > blocks allocations over either cap
 Test Files  7 passed (7)
      Tests  71 passed (71)
```
