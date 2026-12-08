# CSCS Access

Research build of the individual housing-access app and institutional demo for **CSCS — Credit Score Communism System** (research lead: Naoto Fujie). Brand: CSCS Online. Planned URL: `access.cscs.platodesignlab.com`.

> A corrected score does not necessarily restore a life.

This is **not** a live service. It does not issue guarantees, broker housing, give legal advice or handle money. Those functions stay disabled until Japanese law, licensing and contract terms have been checked with experts.

## What works

| Area | Status |
|---|---|
| Landing page, JA/EN, light/dark/large text, phone-first PWA (installable, offline shell) | Working |
| Tokyo housing-support search (16 official sources, each with source and last-checked date) | Working |
| Screening records and deadlines stored **only on the device** (localStorage), export/import/delete | Working |
| Three clocks (Credit / System / Bodily) with system-vs-bodily gap warning | Working |
| Appeal letter drafting (4 types, JA/EN templates; optional AI polishing with PII masking) | Working (AI off by default) |
| Anonymous screening-experience survey (k ≥ 5 suppression) and institutional-problem reports | Working |
| Collective guarantee simulator (synthetic) | Working |
| Research dashboard (synthetic metrics + real anonymous survey totals) | Working |
| Institutional demo: login, roles, org isolation, cases, AI Legal Logic stages, deadlines, property holds, guarantees (simulation, caps, idempotency), Marx Machine costs, Arendt Machine governance, MHEG structure, members, audit log export | Working |
| Partnership/demo request form | Working |
| Privacy policy, terms (drafts), open problems page, link to the paper | Working |
| **Research Credit Sharing (RCS) Phase 1**: research registry with local hashes, append-only evidence vault with hash-chain ledger, contribution graph, collective verification, credit dimensions as states (no scores), rule governance, privacy export/deletion — `/en/rcs` | Working (fictional demo data) |
| **RCS Phase 2**: six attribution relations incl. non-human contributors, separate similarity/access/use claims, evidence facets, individual measurements, utilization audit, collective guarantee (no money), opportunity preservation, discard threshold (RDT), rules whose parameters take effect, institution simulator (synthetic), invitations, rate limits, privilege log | Working (fictional demo data, synthetic simulation) |
| RCS not built: external research infrastructure, automated similarity detection, any money | Not implemented |
| **Book VII common base (Phase 3)**: registers and scoped references, capacity commitments, mandates, RDT/WDT/CDT studies, time dividend, falsification gates, institutional expiry and replacement — `/en/rcs/constitution` | Working (synthetic data) |
| **Book V RSRS (Phase 4)**: research problems, operation graph, heterogeneous bearers, proposed vs verified capabilities, allocation rounds with bundles and failure-domain independence, consent/reservation/independent verification, refusal–exit–appeal–re-entry, redistribution records, versioned standards with successor probes, §12 lab — `/en/rcs/rsrs` | Working (synthetic data) |
| **Book III autonomous production (Phase 5)**: twelve constructed industries A–L, WDT diagnostic with P/WDE apart, capital predicates and evidence registers without a score, rights over a line per action, time saved vs returned, §11 lab (Study I and exact countermodels reproduced) — `/en/rcs/production` | Working (constructed data) |
| **Recourse After Approval (Phase 6)**: per-case access stages with evidence and clocks, the eight-stage transaction, platform vs staffed-only route funnel, bounded guarantor reserve with run-off and recorded denials, eleven-arm simulator — `/en/org/recourse` | Working (synthetic; no real guarantee or money) |
| **Book IV protective operations (Phase 7)**: operation cases with MSOI evidence addresses, the nine candidates, a responsibility profile, scoped and reviewable restrictions with separate historical / present / restoration / obligation clocks and kept refusals; lab with Study A (exact), separation witnesses and Study B — `/en/rcs/protection` | Working (constructed; no person, score or prediction) |
| **Book VI quantum-age atlas (Phase 8)**: investigations with a target service and technology contrast, dependencies at MS0–MS10 with a one-at-a-time withdrawal reading, claims on the twenty features C01–C20 (presence / retention / expiration, each with its own evidence rule) and a register reading that never sums; lab reproducing Experiments Q, P, T, E, B, S, the light-delay check and the RDT witness exactly — `/en/rcs/atlas` | Working (constructed; classical simulation only, no quantum hardware) |

See [docs/OPEN_ISSUES.md](docs/OPEN_ISSUES.md) for what is not done.

## Monograph implementation map

Top-level specification: *Credit Score Communism System* (Naoto Fujie, P/A Institute, 7 December 2026), Books I–VII and the research supplement *Recourse After Approval*. This table is the single place that tracks how far the software follows the text. A theory written in a document is not counted as implemented: an item is **Implemented** only when it has database model, domain logic, API, UI and tests.

Statuses: **Implemented** · **Partial** · **Not Implemented** · **Research Only** (synthetic or constructed studies; no real-world claim) · **Legally Disabled** (stopped until legal review) · **Source Missing** (the text needed is not in hand).

Extraction depth: Book VII (Phase 3), Book V (Phase 4), Book III (Phase 5), the supplement *Recourse After Approval* (Phase 6), Book IV (Phase 7) and Book VI (Phase 8) were read in full. Each other book is read in full at the start of its phase; until then its rows are at chapter level.

| Source | Item | DB | Logic | API | UI | Sim | Tests | Status |
|---|---|---|---|---|---|---|---|---|
| **Book VII** §2 | Non-Conversion Constitution: 8 registers, prohibited inferences, 5 dispositions | `cx_attestations` | `constitution/core.ts` `checkConversion`, `dispositionProblems` | `/api/v1/constitution/attestations` | `/rcs/constitution` | — | unit + `rcs_phase3` | Implemented |
| VII §3 | Scoped references: 6 transmissions, field scoping, refused attempts kept | `cx_references` | `scopeFields`, `requestReference` | `/constitution/references` | `/rcs/constitution` | — | unit + integration | Implemented |
| VII §3 | Capacity: A(k,t) and B − E ≥ g, no unit conversion, stale certificate blocks new commitments, one registration per physical resource, idempotent requests | `cx_resources`, `cx_capacity_certificates`, `cx_commitments` | `checkCapacity`, `commit` (row lock) | `/constitution/resources/*`, `/commitments/[id]` | `/rcs/constitution/resources` | — | unit + integration | Implemented (synthetic resources) |
| VII §3 | Real financial pool | check constraint | — | — | — | — | integration | Legally Disabled |
| VII §3 | Emergency suspension of one unsafe operation, surviving route, review ≤ 14 days, lifted by another member | `cx_suspensions` | `suspend`, `liftSuspension` | `/resources/[id]/suspensions`, `/suspensions/[id]` | resources page | — | integration | Implemented |
| VII §3 | Eight-stage transaction and separate clocks (application … renewal), shown per housing case | `case_access_events` | `TRANSACTION_STAGES`, `transactionView`, `holdSecuredInTime` | `/org/cases/[id]/access` | case page | — | unit + `recourse_phase6` | Partial (housing cases only; other domains not modelled) |
| VII §4 | RDT: T ∧ E ∧ I ∧ D, economic RDT = E, X observed apart | `rcs_rdt_observations` (5 axes), `cx_threshold_*` | `evaluateThreshold`, `rdtThreshold` | `/rcs/rdt`, `/constitution/thresholds` | `/rcs/rdt`, thresholds page | — | unit + integration | Implemented (corrected from 3 axes) |
| VII §4 | CDT: local T ∧ D ∧ G ∧ V, wider + S, capital-discard event ≠ finding | `cx_threshold_*` | `evaluateThreshold` | `/constitution/thresholds` | thresholds page | — | unit + integration | Implemented (records only; no CDT model run) |
| VII §4 | RDT × CDT reading within one declared relation | — | `interpretRdtCdt`, `interpretPair` | `GET /constitution/thresholds?rdt&cdt` | — | — | unit + integration | Partial (no UI) |
| VII §4 | Creditor-class safeguards: separated, bounded mandates by adopted decision; incidence report | `cx_mandates` (+ trigger) | `mandateProblems`, `creditorClassReport` | `/constitution/mandates` | expiry page | — | unit + integration | Implemented |
| VII §4 | Constructed CDT panels (216 configurations; 144 matched worlds) | — | — | — | — | — | — | Source Missing (separate CDT paper) |
| VII §5 | IROS, responsibility across succession, evaluator migration | — | — | — | — | — | — | Not Implemented (Phase 7/8) |
| VII §6 | MS0–MS10 addresses, Five-S contract, quantum infrastructure map | `rcs_attributions.msoi_interval` | `msoi.ts` (not routed) | — | — | — | — | Partial (Phase 7/8) |
| VII §7 | Autonomous Science Time Dividend: incidence of 8 time categories, shifted work, recapture, supported discretionary time | `cx_time_entries` | `timeDividend` | `/constitution/time` | `/rcs/constitution/time` | — | unit + integration | Implemented (self-reported) |
| VII §7 | ON10 controlled design; Alien Sensor Realism; refusal of translation | — | — | — | — | — | — | Research Only (no app function planned) |
| VII §8 | Eight falsification gates, reported separately, mandatory gates never cancelled, helped vs harmed | `cx_gate_reports` | `gateSummary` | `/constitution/gates` | `/rcs/constitution` | — | unit + integration | Implemented |
| VII §8 | Four/five-arm coupled comparison (incumbent, staffed, scheduler, coupled, resource-only) | — | — | — | — | — | — | Not Implemented (Phase 10 simulator) |
| VII §9 | Institutional expiry, transformation, replacement: collective decision, objection window ≥ 14 days, six criteria, obligations inventory, retention, funded run-off, recourse tested before/during/after by someone other than the proposer; status changes only through a case (DB trigger) | `cx_institutions`, `cx_expiry_*`, `cx_obligations`, `cx_retention_plans`, `cx_recourse_tests` | `expiryNext`, `expiryAction` | `/constitution/expiry` | `/rcs/constitution/expiry` | — | unit + integration | Implemented |
| VII §1 | Collective governance (one member one vote, trial then confirmation, affected-majority, appeals) | `rcs_proposals`, `rcs_votes` | `rcs/governance.ts` | `/rcs/proposals` | `/rcs/governance` | — | Phase 2 tests | Implemented (RCS only; CSCS Access governance separate) |
| VII | Collective control of productive resources: seven distinct rights granted by adopted decision | `cx_resource_rights` | `hasRight`, `grantRight` | `/resources/[id]/rights` | resources page | — | unit + integration | Partial (rights recorded; not yet enforced on every operation) |
| **Book I** I–II | Scored person, four transitions and three clocks, Marx Machine, Arendt Machine | org tables | `lib/clocks`, governance | `/api/v1/org/*` | `/housing`, `/cases`, `/org/governance` | guarantee sim | unit + `api` | Implemented (research build) |
| I III §10–12 | AI Legal Logic, four challenges, evidence without a permanent file | org case tables | appeal drafting | `/api/v1/appeal` | `/appeal` | — | unit | Partial |
| I Sched. C | MHEG: twelve guarantees, three findings, three dated closing answers | `mheg_items` (numbered 1–12) | — | `/org/mheg` | `/org/governance` | — | — | Partial: item texts are now available in Schedule C and are not yet in the software |
| I IV §13–16 | Collective guarantee and appeal infrastructure; financing the capacity to undertake risk | `guarantees` (simulation only) | guarantee sim | `/org/*` | `/guarantee` | yes | unit | Implemented as simulation · real guarantees Legally Disabled |
| I Appendix A–B | Contract and case audit schedules | — | — | — | — | — | — | Not Implemented |
| **Book II** | RCS: research credit vector, evidence commons, AI-utilization audit, joint control, comparative synthetic mechanism study | `rcs_*` | `lib/rcs/*` | `/api/v1/rcs/*` | `/rcs/*` | `simulator.ts` 2.0 | Phase 1–2 tests | Implemented (fictional data) |
| II §11 | Deployment roadmap and institutional business model | — | — | — | — | — | — | Legally Disabled (payments) |
| **Book III** §2.4, §6.1 | Two departments with energy/material limits; reproduction-closure test (an empty panel is not independence) | — | `production/core.ts` `departmentStep`, `closureTest` | — | — | — | unit | Partial (pure logic only; Study IV not re-run) |
| **Book III** §2.6, §11.11 | Replacement labour content v = l(I − A)⁻¹ in exact rationals: (26/11, 34/11) → (0, 0) | — | `Frac`, `labourContent`, `labourCountermodel` | `/production/lab` | `/rcs/production/lab` | yes | unit (exact) | Research Only |
| **Book III** §2.6 | Six capital-form predicates classified separately (warranted / contradicted / unresolved), never a capital score; four candidate configurations can coexist | `pr_observations` (family `capital`) | `capitalReading` | `/production/industries/[id]/observations` | `/rcs/production/[id]` | — | unit + `rcs_phase5` | Implemented (configuration requirements are a provisional reading of §2.6) |
| **Book III** §4.1, §4.2 | Eight industrial evidence registers per activity, not per person; participation and relation change as independent axes | `pr_observations` (family `evidence`) | `latestStates`, `selfSubstitution` | same | same | — | unit + `rcs_phase5` | Implemented |
| **Book III** §5 | WDT: q_j, floor 0.95, renewal, five-cycle NPV; T, E, D computed; P and WDE recorded from evidence, WDE not a conjunct; masked bottleneck; disconnection pair (D_F, D_G); optional link to a Book VII WDT study (P here ≈ I there) | `pr_wdt_runs`, `pr_observations` (family `wdt_apart`) | `wdtCompute`, `wdtVerdict`, `disconnectionReading` | `/production/industries/[id]/wdt` | `/rcs/production/[id]` | — | unit + `rcs_phase5` | Implemented (constructed diagnostic; never used for an employment decision) |
| **Book III** §11.2 | Study I: 384 worlds; T 192, E 176, P 192, D 72, compound 28, WDE 192, 178 / 14, masked 96 | — | `studyOne` | `/production/lab` | `/rcs/production/lab` | yes | unit (matches the book exactly) | Research Only |
| **Book III** §7 | Twelve conditional futures A–L as industries: assets, labour and capital dependence, automation, maintenance, energy and resource limits, critical dependency, intervention, defeat test (EN/JA) | `pr_industries` (seeded idempotently; `real` refused) | `INDUSTRY_FIXTURES` | `/production/industries` | `/rcs/production` | — | unit + `rcs_phase5` | Implemented (constructed); real workplaces Legally Disabled |
| **Book III** §7.1, §11.11, §11.13 | Exact countermodels: allocation 20 vs 100 (shock 60); cash transfer 80 → 80; nonmonetary gate 6/3 vs 4 (48); franchise 7/12 vs 4/9 | — | `allocationCountermodel`, `cashTransferCountermodel`, `nonmonetaryGate`, `franchiseWitness` | `/production/lab` | `/rcs/production/lab` | yes | unit (exact) | Research Only |
| **Book III** §9.3 | Rights over a line kept apart: own, manage, use, stop, repair, redistribute, revise standard; each action needs its own live right held by the actor; a stop names a surviving route | Book VII `cx_resource_rights`, `pr_line_actions` (check) | `ACTION_RIGHT`, `lineActionProblems` | `/production/industries/[id]/actions`, `/link` | `/rcs/production/[id]` | — | unit + `rcs_phase5` | Implemented (holder matched to the member's handle; acting for a collective holder not modelled) |
| **Book III** §9.2, §10 | Labour time saved by automation vs free time actually returned (income maintained), with reassignment, unpaid shift and recapture; cohort aggregates of ≥ 5 only | `pr_time_accounts` (check) | `timeReturn` | `/production/industries/[id]/time` | `/rcs/production/[id]` | — | unit + `rcs_phase5` | Implemented |
| **Book III** §9.4, §9.5 | Relation ledger (five registers) and class-formation registers S/A/M/E/R | `pr_observations` (families `relation`, `formation`) | `latestStates` | observations | `/rcs/production/[id]` | — | `rcs_phase5` | Partial (recorded only; no transition analysis) |
| **Book III** §11.3–§11.10, §11.12–§11.13 | Studies II–VII (circulation, equipment access, two-department stress, zero-wage limit, association and franchise panels) | — | — | — | — | — | — | Source Missing (the Python supplements are not in hand); re-implementation planned for the Phase 9 integration simulator |
| **Book III** §12 | Prospective pilot stages and intervention contract | — | — | — | — | — | — | Research Only (no field pilot; legal review first) |
| **Book IV** §4–§5 | Case contract (Appendix B): specified operation, independent endpoint, boundary, horizon, rule version. Evidence addressed by MSOI MS0–MS10, windows T0–T6, six bridge kinds, five statuses, Five-S, separate occurrence / acquisition / verification clocks, seven loss kinds; missing ≠ negative | `po_cases`, `po_evidence` (checks) | `protection/core.ts` `evidenceProblems` | `/api/v1/protection/cases…`, `/evidence` | `/rcs/protection`, `/rcs/protection/[id]` | — | unit + `rcs_phase7` | Implemented (constructed cases; real incidents Legally Disabled) |
| **Book IV** §6 | Nine functional candidates A U I D C V L R F as a description of one operation; present/absent only with this case's evidence | `po_candidates` (check) | `CANDIDATES` | `/cases/[id]/candidates` | case page | — | `rcs_phase7` | Implemented |
| **Book IV** §7.1 | Plural responsibility profile G P C W K N L B R, bearers are offices; never summed | `po_profile` | `PROFILE` | `/cases/[id]/profile` | case page | — | `rcs_phase7` | Implemented |
| **Book IV** §7.4, §9.1, §9.4, §12.2 | Scoped restriction of one operation of a pseudonymous channel: evidence, authority, alternative route, review ≤ 14 days, no self-concern; basic support / challenge / participation / protected services never restrictable; prohibited grounds (poverty, credit, prior record, dissent, complaint against an official, protected characteristic, biometrics, predicted offending) refused and kept | `po_restrictions` (checks), `po_refusals` | `restrictionProblems` | `/cases/[id]/restrictions` | case page | — | unit + `rcs_phase7` | Implemented |
| **Book IV** §7.4, §10.6 | Independent review (not the decider, not the offices involved); retain sets a new date, nothing renews by itself; unknown ≠ finding, two unknowns → escalation; overdue = institutional failure. Separate clocks: historical H, present P, restoration D/S (substitute ≠ original), obligations (fulfilled only with evidence) | `po_reviews`, `po_findings`, `po_deliveries`, `po_obligations` | `reviewProblems`, `clocks`, `obligationState` | `/restrictions/[id]/reviews·findings·deliveries`, `/obligations/[id]/fulfil` | case page | — | unit + `rcs_phase7` | Implemented (escalation is shown, not routed to an external body) |
| **Book IV** §8 | Study A: 512 assignments, positives 48/32/64/16/8, minimal sets, Figure 1 subtraction contrasts, exchange audit 10/16/4/6/10/2, 7 classes, 5 active | — | `fixture`, `studyA` | `/protection/lab` | `/rcs/protection/lab` | yes | unit (matches the book exactly) | Research Only (fixture reconstructed; model.py not in hand) |
| **Book IV** §6.2 | Separation witnesses: 16 assignments; contact vs permission, incidence vs restoration | — | `separationWitnesses` | `/protection/lab` | lab | yes | unit | Research Only |
| **Book IV** §10.1–§10.3 | Study B: 64 conditions × seeds, nine arms (app/assisted, direct/scoped/dual, broad freeze, hold, staff equivalent, no recourse), paired contrasts, common failure | — | `studyB`, `bRun` | `/protection/lab?seeds=` | lab | yes (own seeds) | unit + integration | Research Only (own seeds; means near the book, same directions) |
| **Book IV** §10.4–§10.7, §11, §12 | Dated queue, continuity, renewal studies; heterogeneous bodies; prospective pilot | — | — | — | — | — | — | Source Missing (continuity.py, renewal.py not in hand) / Research Only (no pilot). Crime prediction, person monitoring, permanent blacklists, automated punishment: never built |
| **Book V** §2 | Division of labour as method, not ontology: refusal, rest and exit legitimate; basic access never conditional on research | no score/rank columns (tested) | `rsrs/core.ts` `participationNext` | `/api/v1/rsrs/participation/[id]` | `/rcs/rsrs/[id]` | — | unit + `rcs_phase4` | Implemented |
| **Book V** §4 | Allocation cycle: bounded problem, decomposition, consent, reservation, execution, independent verification, failed/withdrawn work back to queue, review of justification | `rs_problems`, `rs_assignments`, `rs_consents`, `rs_reviews` | `assignmentNext`, `operationAfter`; store `assignmentAction` | `/api/v1/rsrs/problems…`, `/assignments/[id]` | `/rcs/rsrs/[id]` | — | `rcs_phase4` | Implemented |
| **Book V** §4 | Retirement only after dependants and residual functions are checked; unmet demand stays visible | `rs_operations` check | `retirementProblems` | `/api/v1/rsrs/operations/[id]` | `/rcs/rsrs/[id]` | — | unit + `rcs_phase4` | Implemented |
| **Book V** §5 | Provisional operational taxonomy (Table 1, nine patterns) | `rs_operations.patterns` | `PATTERNS`, `PATTERN_TABLE` | — | `/rcs/rsrs` | — | unit | Implemented |
| **Book V** §6 | OOSA record: contracts, prerequisites, failure conditions, temporal validity; acyclic by construction | `rs_operations` | store `addOperation` | `/problems/[id]/operations` | `/rcs/rsrs/[id]` | — | `rcs_phase4` | Implemented (bounded iterations for feedback loops not modelled) |
| **Book V** §7, §7.1 | Joint bundles, capacity Σa·y ≤ A, budget, precedence, verified capability, consent, unknown capability ≠ zero (exploratory only), failure-domain independence for replicates, unmet demand with binding constraints | `rs_rounds`, `rs_assignments.domains` | `schedule`, `coverBundles`, `readyOps` | `/problems/[id]/rounds` | `/rcs/rsrs/[id]` | — | unit + `rcs_phase4` | Implemented (greedy heuristic) |
| **Book V** §7 | Vector comparison of allocations, Pareto set, no person score | `rs_rounds.comparison` | `compare`, `pareto` | round response | `/rcs/rsrs/[id]` | — | unit | Implemented |
| **Book V** §8 | RDT T∧E∧P∧D with RDE (X) observed apart; operation retirement separate from access termination | Book VII `cx_threshold_*`, `rs_events` | Book VII `evaluateThreshold`; `EVENT_RULES` | `/constitution/thresholds`, `/rsrs/events` | `/rcs/constitution/thresholds`, `/rcs/rsrs/events` | — | Phase 3 + 4 tests | Partial (no automatic link from rounds to threshold studies) |
| **Book V** §8 | Time dividend; ON10 practice as a prospective controlled design | Book VII `cx_time_entries` | `timeDividend` | `/constitution/time` | `/rcs/constitution/time` | — | Phase 3 tests | Partial (ON10 design not built; Research Only) |
| **Book V** §8.1 | CDT registers; RDT and CDT independent | Book VII | `interpretRdtCdt` | `/constitution/thresholds` | `/rcs/constitution/thresholds` | — | Phase 3 tests | Partial |
| **Book V** §9 | Proposed capability ≠ achieved; augmentation needs performance, retention, transfer by independent testers; only the person proposes for their own body | `rs_capabilities`, `rs_capability_tests`, trigger `rs_capability_guard` | `capabilityStatus` | `/bearers/[id]/capabilities`, `/capabilities/[id]/tests` | `/rcs/rsrs/bearers` | — | unit + `rcs_phase4` | Implemented |
| **Book V** §9, §13 | No allocation starts augmentation, bodily intervention or instrument control without an adopted approval; real bodily intervention cannot be registered | `rs_operations` check, trigger `rs_assignment_guard` | `needsApproval` | `/assignments/[id]` | `/rcs/rsrs/[id]` | — | `rcs_phase4` | Legally Disabled (real); approval gate Implemented |
| **Book V** §10, §10.1 | Federation of local nodes; compositional question generation with provenance | `rs_events` (`new_generation`) | `EVENT_RULES` | `/rsrs/events` | `/rcs/rsrs/events` | — | `rcs_phase4` | Partial (record only; no federation, no candidate search) |
| **Book V** §11 | Substitution, exclusion, retention, new generation, inheritance, standard revision, effective access kept apart | `rs_events` | `EVENT_KINDS`, `eventProblems` | `/rsrs/events` | `/rcs/rsrs/events` | — | unit + `rcs_phase4` | Implemented |
| **Book V** §11, §12.7, §12.13 | Versioned standards: trial, cross-version test, witnessed probe (record / power / recognition loss), hard floors, lost capacities, collective adoption; adopted standard changes the scheduler | `rs_contracts` | `probeVerdict`, `contractAdoptionProblems` | `/rsrs/contracts…` | `/rcs/rsrs/standards` | — | unit + `rcs_phase4` | Implemented (probe is a witnessed record, not an automated replay) |
| **Book V** §12 | Accounting comparison, 32 conditions × 6 labels (Table 2) | — | `accountingModel` | `/rsrs/lab` | `/rcs/rsrs/lab` | yes | unit (matches Table 2) | Research Only |
| **Book V** §12.12 | Exact ready-batch reference vs greedy (Table 10 design) | — | `exactReference`, `benchmark` | `/rsrs/lab`, round comparison | `/rcs/rsrs/lab` | yes (own seeds) | unit | Research Only (book's keyed instances: Source Missing) |
| **Book V** §12.1–§12.11, §12.13–§12.15 | Graph, longitudinal, removal, composite (1,024 configurations), successor-evaluator and renewal experiments | — | — | — | — | — | — | Source Missing (the Python scripts are not in hand); re-implementation planned for the Phase 9 integration simulator |
| **Book V** §13 | Prototype: registries, graph, ledger, proposal engine, consent/refusal, validation queue, governance log; lifecycle with responsible authority | as above; ledger types `rs_*` | as above | as above | `/rcs/rsrs/*` | — | `rcs_phase4` | Implemented (synthetic); real pilot not run |
| **Book V** §14 | Failure conditions: review stops new rounds; successor removing refusal/recognition fails adoption; RSRS itself expires through Book VII | `rs_reviews`, `cx_expiry_cases` (RSRS institution) | `contractAdoptionProblems`, Book VII `expiryNext` | as above | as above | — | `rcs_phase4` | Partial (coverage floor not computed automatically) |
| **Book VI** §3–§4, App. B | Investigation contract (service, technology contrast, task, interval, boundary); MS0–MS10 atlas (Table 1); dependencies per address with accessibility, contractual / physical necessity, capacity to replace, shared root, temporal validity, evidence quality; inaccessible ≠ assessed; unknown = not recorded; MS9–MS10 hypothetical unless documented | `qa_investigations`, `qa_dependencies` (checks) | `atlas/core.ts` `dependencyReading`, `HYPOTHETICAL_UNLESS_DOCUMENTED` | `/api/v1/atlas/investigations`, `/[id]`, `/[id]/dependencies` | `/rcs/atlas`, `/rcs/atlas/[id]` | — | unit + `rcs_phase8` | Partial (App. B physical-trace fields — instrument versions, time uncertainty, calibration, raw observations — not modelled) |
| **Book VI** §3, §5 | Twenty-feature register COS-FP (Table 2) with executed scope M/E/X/U; presence, retention (baseline + perturbation + renewed observation) and expiration (previous positive + withdrawal + invisibility / inactivity / displacement excluded) as separate claims; latest claim per feature and kind; no composite score; C10/C11 shared input flagged; C05 needs value-form analysis | `qa_claims` (checks mirror the rules) | `claimProblems`, `registerReading`, `FEATURE_SCOPE`, `SHARED_INPUT` | `/[id]/claims` | `/rcs/atlas/[id]` | — | unit + `rcs_phase8` | Implemented (vocabulary for investigation; never a person, institution or capital score) |
| **Book VI** §6 | Experiment Q: exact density-matrix Grover search, n = 3–5, λ ∈ {0.3, 0.15, 0.05, 0}, 224 evaluations, trace / PSD / closed-form checks; classical and spiking comparators 8/8 | — | `groverDensity`, `experimentQ` | `/api/v1/atlas/lab` | `/rcs/atlas/lab` | yes | unit (Table 3 to six decimals) | Research Only (classical simulation; no quantum processor; labelled `classical_simulation` everywhere) |
| **Book VI** §7–§8 | Experiment P: 4,032 factorial trajectories, seven closed accounts, A(t)/L(t) windows; Table 5, Table 6, signature cycles 14,700 / 4,620, manager / spiking / administrative parity, no-role capital 136/168 | — | `pTrajectory`, `experimentP` | lab | lab | yes | unit (every published number) | Research Only (model reconstructed from published numbers; model.py not in hand) |
| **Book VI** §9–§10 | Experiment T (carry vs funded release, Table 7); Experiment E (entry under standing rules, Table 8, blocked entry never ends common, worked example) | — | `experimentT`, `experimentE` | lab | lab | yes | unit | Research Only (extension.py not in hand) |
| **Book VI** §11–§12 | Experiment B (128 evidence fixtures), Experiment S (22 withdrawals: 0 without / 7 with authorisation), light-delay remote control (499 s / 2495 s vs a 900 s deadline), RDT witness 336 / 288 / 72 / 72 | — | `experimentB`, `experimentS`, `remoteDelay`, `rdtWitness` | lab | lab | yes | unit | Research Only |
| **Book VI** §13–§16 | Body without privileged cogito, quantum research infrastructure, collective governance with RSRS / CSCS / ON10, a joint quantum-research pilot, empirical defeat conditions | — | — | — | — | — | — | Not Implemented (concepts shown in the limits; the pilot and ON10 practice are not run). No quantum hardware is used; nothing is labelled quantum-tested |
| **Recourse After Approval** | Approval ≠ access: approved / conditional / timely / unit offered / contract / move-in / retained 30·90 days / agreed exit / access lost / support lapse·restore; prerequisites, evidence and once-only rules; gap and route reading; separate clocks | `case_access_events`, mirrored into `cases.moved_in_on` | `recourse/core.ts` `accessProblems`, `accessReading` | `/api/v1/org/cases/[id]/access` | case page access section (EN/JA) | — | unit + `recourse_phase6` | Implemented |
| Recourse | Route assignment (platform vs staffed-only control arm) and funnel per route; paired gains/losses | `cases.route` | `funnel`, `paired`, `subtractionVerdict` | `/org/cases/[id]/route-assignment`, `/org/recourse` | `/org/recourse` | — | unit + integration | Implemented (descriptive comparison; no causal claim) |
| Recourse | Bounded reserve: cap ¥210,000, B − E ≥ cap, no new commitment after sponsor exit, run-off of existing commitments, denials recorded | `guarantor_funding`, `guarantors.exited_at`, `guarantee_denials` | `admissible`, `runReserve`, `sixCase` | `/org/guarantors/[id]/funding·exit·ledger` | guarantees page ledger card | six-case worked example | unit + integration | Implemented (simulated money only; real guarantee Legally Disabled) |
| Recourse | Eleven-arm simulator over 32 conditions (scarce stock, drift, capture, small facility, shock) | — | `panel`, `runArm` | `/org/recourse/sim` | `/org/recourse` | yes (own seeds) | unit | Research Only (own seeds; Table 3 not reproduced exactly) |
| Recourse | Second panel, day-order sensitivity, native allocation algorithms, global recourse reference | — | — | — | — | — | — | Source Missing |
| **General Conclusion** | Institutional contract before an application; common research register; self-subtraction programme | partly `cx_*` | — | — | — | — | — | Partial |

## Quick start (local)

Requires Node 24 and PostgreSQL 14+ (17 used here).

```bash
npm install
cp .env.example .env.local   # then fill DATABASE_URL and DEMO_PASSWORD
npm run db:migrate
npm run db:seed              # two synthetic demo organisations
npm run db:seed:rcs          # fictional RCS researchers, works and rules
npm run build && npm start   # http://localhost:3020
```

On a Mac, `./scripts/start-local.sh --seed` does all of this (see [docs/RCS.md](docs/RCS.md#5-running-it-on-a-mac)).

This checkout uses a project-local database cluster in `.pgdata/` (port 54329); `npm run db:start` / `npm run db:stop` control it.

Demo logins are `admin-a@demo.cscs.test`, `caseworker-a@…`, `viewer-a@…`, `admin-b@…`, `researcher@…`, `operator@…` with the `DEMO_PASSWORD` you set in `.env.local`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js (port 3020) |
| `npm run typecheck` | TypeScript |
| `npm test` | Vitest: unit + integration (resets the `*_test` database) |
| `npm run check:links` | Checks every external link still responds |
| `npm run db:migrate` / `db:seed` / `db:seed:rcs` | Apply `db/schema.sql`; seed synthetic demo data |
| `./scripts/start-local.sh [--seed] [--dev]` | Start database, migrate, build and serve on a Mac |

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · PostgreSQL via `pg` (runs on Supabase or Neon unchanged) · Zod · Anthropic SDK (optional) · Vitest.

## Documents

- [docs/RCS.md](docs/RCS.md) — Research Credit Sharing: sources, decisions, API, simulator results, security, audits and verdict
- [docs/DATABASE.md](docs/DATABASE.md) — schema and design rules
- [docs/API.md](docs/API.md) — API specification
- [docs/DEPLOY.md](docs/DEPLOY.md) — deployment steps
- [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) — test results
- [docs/OPEN_ISSUES.md](docs/OPEN_ISSUES.md) — unresolved issues
- Paper: https://philpapers.org/rec/FUJCSC
