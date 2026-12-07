# CSCS — Research Credit Sharing System (Phases 1 and 2)

A research build inside CSCS Access. Researchers keep shared records of contributions and evidence, have them verified by others, and govern the rules used to evaluate them. Phase 2 adds attribution relations for human and non-human contributors, utilization audits, collective guarantees without money, opportunity preservation, the researcher discard threshold (RDT), rules whose parameters take effect, and an institution comparison simulator. It does **not** score researchers, rank them, or exclude anyone automatically.

All records in the demo are fictional, and the simulator runs on synthetic agents. Nothing in this build detects real research misconduct or shows that the approach works socially.

- Pages: `/en/rcs` and `/ja/rcs` (English primary, Japanese switch)
- API: `/api/v1/rcs/**`
- Code: `src/lib/rcs/`, `src/app/[lang]/rcs/`, `src/app/api/v1/rcs/`, `src/components/rcs/`
- Schema: the `rcs_*` tables at the end of `db/schema.sql` (Phase 2 section at the very end)

## 1. Sources and implementation decisions

### 1.1 Sources checked for Phase 2

| Requested source | Found locally | Used for |
|---|---|---|
| CSCS, latest version | The 52-page integrated monograph only. A longer "latest" version was **not found**. | Deadline vs remedy time, holds and bridges, guarantees surviving a guarantor's exit, "no financial stake confers a right to alter eligibility", silence is not consent, witness ≠ decision-maker |
| *The Political Economy of Xenoscience* | **Not found as a separate paper.** Section 3C of the Xenoscience publication ("Political Economy of Nonhuman Physics") was used. | Warrant, authorization, capability and appropriation kept apart and never collapsed into a score; differentiated access |
| *The Ghost-Workerization of AI Society* | Found (archive copy) | The six conditions used in audits; evidence levels A documented / B structural inference / C withheld; non-disclosure recorded as a finding, not as proof |
| *Operational-Shape Realism* | Found (*Operational Shapes*, *Multiscale Operational Shape Realism*) | Relation types need their own evidence; causal contribution is not normative responsibility |
| 責任的作動形状実在論 (Responsible Operational-Shape Realism) | **Not found as a separate paper.** The responsibility section of the MSOI publication was used. | Thick responsibility needs an applicable rule, attribution, control and a way to answer: the four normative relations require a rule reference |
| MSOI | Found (*Multiscale Operational Shape Index*) | Eleven intervals MS0–MS10 as optional, removable identifiers, never a ranking; claim statuses supported / contradicted / unresolved / not observed / not applicable |
| RDT | **No paper found.** Only the pa.lab data model, which treats RDT as documented points where support or access was withdrawn. | The three separate axes were specified by the Phase 2 directive, not by a source text |

Because three sources were not available, this build does **not** claim to implement *The Political Economy of Xenoscience*, Responsible Operational-Shape Realism or an RDT theory in full. It implements the specific rules the directive and the available texts state.

### 1.2 Phase 1 points corrected in Phase 2

| Phase 1 | Problem | Phase 2 |
|---|---|---|
| Seven invented MSOI "scales" (artifact, contribution, …) | Not the MSOI paper's model | Dimensions carry MSOI intervals (MS6 or MS7); attributions may carry any of MS0–MS10. Intervals are labels only. |
| AI recorded only as "usage", never as a contributor | Erased non-human causal contribution | AI systems, instruments, autonomous labs, computing and biological substrates can hold **causal** and **epistemic** relations. Phase 1's rule still stands for *contributions* (a human-credit record). |
| One "relation" between works, including `independent_discovery` | Similarity could be read as discovery or use | Seven separate claims: similarity, priority, accessibility, actual access, independent discovery, causal dependence, actual use. Each is verified on its own. Independent discovery is only ever an asserted claim. |
| `opportunity_access` always `not_measured` | No opportunities existed | Computed from participations. The Phase 1 test that expected `not_measured` now expects `not_assessed` for a member with none (an intended change). |
| Evidence shown as one record | Hash, holding, time and authorship blurred | Six facets per evidence record (see §3.2). |

### 1.3 Decisions kept from Phase 1

| Issue | Decision |
|---|---|
| "Credit indicators" | Seven **dimensions**, each a **state** with basis, date, validity, what is missing and any dispute. No numbers, totals or ranking; no score column anywhere (a test checks the whole schema, including Phase 2 tables). |
| Live authority vs historical evidence | An expired state stops counting as current; the contribution record stays. |
| Rule expiry | Founding rules expire; adopted rules are reviewed after 365 days and expire after 730 unless confirmed. |

## 2. What is implemented and what is not

| Screen | Status |
|---|---|
| Dashboard, Registry, Evidence Vault, Contribution Graph, Collective Verification, Profile, Privacy | Implemented (Phase 1, extended) |
| Attribution relations, relation claims, evidence facets (on the work page) | Implemented |
| Individual measurements (on your own profile) | Implemented |
| Utilization Audit (list and detail) | Implemented |
| Research Opportunity Preservation | Implemented |
| Collective Credit Guarantee | Implemented, **non-monetary** |
| Researcher Discard Threshold | Implemented |
| Rule Governance with parameters | Implemented |
| Institution comparison simulator | Implemented (synthetic) |
| Security and transparency, invitations | Implemented |

**Not implemented:**

- verification of independent timestamp tokens (RFC 3161, OpenTimestamps): stored and shown as "asserted, not verified";
- connection to external research infrastructure (ORCID, DOI registries, repositories);
- automated similarity detection: deliberately not built, so that nothing accuses anyone automatically;
- money: no payments, deposits, financial guarantees or resource purchases;
- notifications, moderation, email verification.

**Known limits:**

- Files are never uploaded. A matching hash shows that someone held the file at a recorded time; it does not show authorship or priority.
- Independence checks are heuristics. They now include same affiliation, invitation links, co-authorship, guarantee links and three-member verification rings, but coordinated fake accounts with unrelated details can still pass.
- Rate limits are per account or client address and only slow abuse.
- A database superuser can disable triggers. The ledger check detects changes to ledgered records afterwards; it cannot prevent them.

## 3. Core rules

### 3.0 Phase 1 rules (unchanged)


- **Evidence is append-only.** A database trigger blocks changes except for withdrawal fields. Each record's content hash goes into `rcs_ledger`, a hash chain (each entry hashes the one before it) written under an advisory lock. `GET /api/v1/rcs/ledger/verify` walks the chain and reports `content_changed`, `not_in_ledger` or `erased_but_present`. Deletions add an `erased` entry instead of breaking the chain.
- **Evidence classes are kept apart:** original, third-party verification, party claim, AI inference. AI inference is never treated as verification.
- **A verification counts as "supported"** only with enough independent verifiers from enough affiliation groups (VER-1; 2 and 2 by default, changeable by governance within fixed bounds). A single verifier gives `single_verifier_only`. Verifications with independence issues are shown but not counted.
- **Objections** to a verification are resolved by a third member who is neither party. An upheld objection excludes the verification.
- **Counterevidence requests** that the owner has not answered within 30 days lower `counterevidence_responsiveness` to `insufficient_evidence`. No one is blocked.
- **Contributions** need confirmation by someone other than the claimant. Non-owners can only claim their own contribution. AI systems cannot be *contributors* in this human-credit record (`422 ai_is_usage_not_contribution`); their causal and epistemic roles are recorded as attributions (§3.1).
- **Visibility:** private, members or public. Others see only what the owner chose to share. Other viewers do not see credit values, only that a dimension exists.
- **Governance legitimacy** (all checks must pass):
  - deliberation lasts at least 7 days;
  - quorum is the larger of 3 and 20% of members;
  - a 2/3 supermajority;
  - support from someone other than the proposer;
  - no single affiliation provides more than half of the yes votes;
  - every objection is answered by someone other than the objector;
  - no appeal is open.

  Round 1 starts a 90-day trial, round 2 confirms or reverts the change, and an appeal reopens deliberation. Rules cannot be changed directly; there is no endpoint for it.
- **Platform administrators have no access to RCS.** Only the `rcs_member` role does.
- Every RCS response sends `Cache-Control: no-store` and `X-Robots-Tag: noindex, noai, noimageai`. Pages carry the same robots meta tags.

### 3.1 Six attribution relations

Causal, epistemic, legal authorship, responsibility, ownership and economic entitlement are stored as separate rows with their own basis and their own verification. The code never derives one from another. Authorship, responsibility, ownership and economic entitlement need the law, contract or rule they rest on (`rule_reference`, enforced in the database). Holders are members, registered entities (including non-human kinds) or free-text parties. On someone else's work a member can only record a relation they hold themselves.

### 3.2 Evidence facets

For each evidence record the work page shows six separate facts: hash registered; possession (shown only if someone later presented a matching file, and only for that time); match with a registered version; registration time (server clock); independent timestamp (none / asserted, not verified / verified — "verified" cannot currently occur); authorship (not established by the record unless a separate legal-authorship attribution is supported).

### 3.3 Individual measurements

Five values per researcher, each with numerator, denominator, period, method text and the ids it counted: reproduction support ratio, independent verifications given, share of own verifications excluded, median days to answer counter-evidence, confirmed contributions. A value is empty when its denominator is 0. They are never combined, and they are visible only to the researcher. Dated snapshots can be saved.

### 3.4 Utilization audit

- An audit starts as a private draft of the claimant. Unverified claims are seen only by the claimant, the respondent (once review starts) and reviewers.
- Reviewers join from the membership; parties cannot review, new accounts cannot join, and link-based conflicts (with either party) make a reviewer "not counted".
- The record holds evidence, counter-evidence, responses, corrections, findings, objections and decisions on objections. Who may add what is fixed per role, and the record is append-only (database trigger).
- A finding names one aspect (similarity, access, use, attribution, return, exclusion …), a status and an evidence level. Findings are summarised per aspect; there is no overall verdict.
- Publication to other members needs: findings recorded, enough independent reviewers from two groups, the respondent heard (or their period ended), no open objections, and the claimant's consent. Published views omit evidence bodies; a respondent who is not a member is not named.
- Nothing is sent to third parties, and no step is automatic.

### 3.5 Collective guarantee (non-monetary)

A member asks for a guarantee for themselves, with purpose, scope of responsibility and term. Others pledge time or support. A guarantee is **in effect** only with enough pledges without independence issues from enough groups (GUAR-1). Self-guarantee, reciprocal guarantees and guarantee rings are detected. Each guarantor's number of live pledges is capped, and the load per guarantor is shown. Withdrawal takes effect after a notice period, during which a replacement pledge can be added. A guarantee keeps the parameters it was opened under. There are no money columns.

### 3.6 Opportunity preservation

Opportunities have capacity, required credit states and access conditions. For each opportunity a member sees **formal eligibility** (criteria met?) and **actual availability** (open, before the deadline, a place left?) separately. Three paths in: the criteria, an effective guarantee, or a named human assistant. Reservations and pauses hold a place for a set time (OPP-1); a lapsed hold frees the place; rejoining reuses the record and keeps the history. Leaving, expiry or a lapsed credit state never deletes contributions.

### 3.7 Researcher discard threshold

Three axes recorded separately: technical substitutability, economic incentive to discard, actual institutional exclusion. Exclusion counts as established only for a documented (level A) event with a date; the database enforces this. Substitutability or incentive never imply exclusion. The view lists preserved opportunities (by path, and resumed after pauses) and rule changes beside the axes, without netting them off. Observations are private unless the subject shares them.

### 3.8 Rules that take effect

Rule versions carry parameters (verification thresholds, credit validity, guarantee rules, hold periods, audit reviewers). A proposal can change them; values outside fixed bounds are refused before any vote. The trial version applies during the trial; reverting restores the previous values. Each verification request, guarantee, audit and opportunity stores the parameters it was opened under, so a new rule never changes past records or decisions retroactively. The proposal page shows before → after values and what they apply to.

### 3.9 Security

- **Signup by invitation** (default). A member at least 14 days old can issue 3 codes per 30 days; codes are single-use, expire after 14 days, and are stored only as hashes. Who invited whom is kept and counts as a link for independence checks for a year. `RCS_SIGNUP=open` works only outside production.
- **Rate limits** per account or client address, stored in the database (fixed windows): signup 5/hour, invitations 10/day, verifications 30/hour, votes 60/hour, audits 5/day, audit entries 60/hour, pledges 20/day, simulations 10/hour.
- **Privilege escalation:** request bodies are parsed with strict schemas (extra fields are dropped: a guarantee is always for the requester, and a test checks that a profile update cannot set `role`). Platform administrators have no access to RCS routes. Role and account-status changes are written by a database trigger to `rcs_privilege_log`, which cannot be updated or deleted; members can read it on the transparency page.
- **Ledger:** every Phase 2 record type is in the hash chain; the check reports changed, missing or wrongly erased records.
- **Conflict of interest and collusion:** declared conflicts, same affiliation, invitation links, co-authorship, guarantee links, reciprocal verification, verification rings of three, reciprocal guarantees and guarantee rings, rotation limits and new accounts. Affected verifications, reviews and pledges are shown but not counted.
- **Private evidence and audits** return the same `404` whether they exist or not.
- **Timestamps** from outside authorities are shown as asserted, never as verified.
- **Deletion and backups:** account deletion removes or anonymises Phase 1 and Phase 2 records, keeps pledges given to others (an issued guarantee continues on its terms), and marks every removed ledgered record as erased. This build makes no backups of its own; an operator who adds them must state how long they are kept.
- **noai is a request, not a barrier.** `noindex`, `noai` and `noimageai` headers and robots tags ask crawlers and AI developers not to index or train on these pages. They do not completely prevent collection or copying by outside parties who ignore them. The privacy and transparency pages say so.

### 3.10 Institution comparison simulator

A synthetic agent model (`src/lib/rcs/simulator.ts`, model `rcs-sim-1.0`) runs on the server and stores configuration, seeds and results.

- **Conditions:** individual eligibility (the control: conventional rank-by-record allocation), each mechanism alone (collective explanation, temporal expiration, opportunity preservation, collective guarantee, collective rule revision, human assistance) and all together.
- **Metrics:** acquisition, retention, false exclusion, false approval, re-entry, guarantee burden concentration (Gini), share of guaranteed places obtained by collusion rings, rule-change power concentration, threshold drift, recovery after appeal, RDT resilience.
- **Method:** every condition runs on the same seeds (12 by default); differences from the control are paired and reported with a 95 % t-interval. Only differences whose interval excludes zero are listed as findings, in both directions. Mechanisms carry costs in the model (gaming of explanations, reduced turnover from held places, guarantor capacity and noise, collusion rings, low turnout in rule votes).
- **No-benefit check:** the same run with each mechanism's intended effect set to zero and its costs kept. Improvements that remain there come from the model's structure, not from the mechanism.
- **Sensitivity sweeps:** collusion, substitutability, record noise, guarantor capacity, allocation (rank vs lottery), scarcity, supermajority.

**Results with the default configuration** (400 researchers, 24 periods, 12 seeds; synthetic):

| Condition | Better than control | Worse than control |
|---|---|---|
| Collective explanation | Recovery after appeal +0.30 | False approval +0.03 (gaming) |
| Temporal expiration | Re-entry +0.11, false exclusion −0.04, RDT resilience +0.05 | Acquisition −0.03 |
| Opportunity preservation | Retention +0.12, RDT resilience +0.04 | Acquisition −0.03 (held places are not reallocated) |
| Collective guarantee | Acquisition +0.02, false exclusion −0.03, re-entry +0.04 | — at default collusion |
| Collective rule revision | Small (≤ 0.01) | — at a 2/3 supermajority |
| Human assistance | Retention +0.01 | — |
| All mechanisms | Retention +0.13, re-entry +0.08, appeal recovery +0.29, false approval −0.03, RDT resilience +0.07 | Acquisition −0.06 |

**Where the conventional system does as well or better, and where CSCS mechanisms cause harm:**

- Acquisition is lower under expiration, preservation and all mechanisms together. Under high scarcity (places for 20 % of researchers) all mechanisms together reach 0.62 against the control's 0.77, with more false exclusions.
- Collusion: as the share of researchers in vouching rings rises from 0 to 0.40, the share of guaranteed places obtained through collusion rises from 0 to 0.26, guarantee burden concentration rises (Gini 0.18 → 0.20), and guarantees increase false approvals.
- Rule revision with a simple majority (0.5) lets the eligibility threshold drift down (−0.07) with the largest group casting about 40 % of the yes votes, and raises false approvals. At a 2/3 supermajority no change passed in the model.
- Higher substitutability concentrates guarantee burden (Gini 0.07 → 0.32) and lowers the control's RDT resilience from 1.02 to 0.72; all mechanisms keep it at 0.87.
- Lottery allocation raises acquisition for all mechanisms together but increases false approvals and false exclusions.
- The no-benefit check still shows some gains (for example lower false exclusion under expiration and higher acquisition under guarantees). Those gains come from how the model frees or reallocates places, not from the mechanisms themselves, and should not be read as support for them.

These are properties of this model under its assumptions. They are **not** evidence about real institutions or researchers, and the parameters were not fitted to any data.

## 4. API (`/api/v1/rcs`)

Common rules are the same as in [API.md](API.md): JSON, same-origin check on every mutation (`403 cross_origin`), and the `cscs_session` cookie. Except where marked public, every route needs an RCS member (`403 rcs_members_only`).

| Method | Path | Purpose |
|---|---|---|
| POST | `/signup` | Create member: `{email, password, displayName, handle, affiliation?}`. Turn off with env `RCS_SIGNUP=closed` (`403 signup_closed`) |
| GET, PATCH | `/me` | Own profile; update `{displayName, affiliation?, orcid?, bio?}` |
| GET | `/me/export?format=json\|csv` | Everything you own; CSV neutralises formulas |
| POST | `/me/delete` | `{confirm:"DELETE"}`: anonymises the profile, deletes works and evidence, removes comment bodies, appends erased ledger entries |
| GET, POST | `/works` | List visible works; create a work with its first version `{kind, title, visibility, aiTraining, version:{label, sha256, …}}` |
| GET, PATCH | `/works/[id]` | Work detail (versions, contributions, AI usage, relations, evidence); change visibility (owner only) |
| POST | `/works/[id]/versions` | Add a version with a hash computed on your device |
| POST | `/works/[id]/check-hash` | `{sha256}` → whether it matches, plus what a match does and does not mean |
| POST | `/works/[id]/contributions` | Claim a contribution `{contributorHandle?, ctype, description}` |
| POST | `/contributions/[id]` | `{action: confirm\|dispute\|withdraw, note?}` |
| POST | `/works/[id]/ai-usage` | `{entityId, purpose, extent}` |
| POST | `/works/[id]/relations` | `{toWorkId, relation, note?}` |
| POST | `/works/[id]/evidence` | `{evidenceClass, kind, …}`; `timestamp_proof` needs authority and value; `original_hash` needs sha256 |
| POST | `/evidence/[id]/withdraw` | `{reason}`; the record stays and is marked withdrawn |
| GET | `/ledger/verify` | Check the hash chain and compare it with the records |
| GET, POST | `/entities` | AI systems, institutions, funders, facilities |
| GET | `/graph` | Nodes and edges you are allowed to see |
| GET, POST | `/requests` | Verification requests `{workId, targetType, targetId, kind, question}` |
| POST | `/requests/[id]/respond` | Owner's answer to a counterevidence request |
| POST | `/requests/[id]/verifications` | `{outcome, method, coiDeclared, coiStatement?, correctsId?}`; the affiliation group comes from the verifier's profile |
| POST | `/verifications/[id]` | `{action:"withdraw", reason}` |
| POST | `/verifications/[id]/objections` | `{grounds}` |
| POST | `/objections/[id]/resolve` | `{decision: upheld\|dismissed, resolution}`; by a third member only |
| GET | `/credit/[handle]` | Credit dimensions as states; values hidden from other viewers |
| POST | `/credit/disputes` | `{dimension, grounds}` |
| GET (public) | `/rules` | Rules in force, with status and expiry |
| GET (public), POST | `/proposals` | List proposals; create `{kind: amend\|new\|retire, targetCode, title, proposedBody?, reason, impactAssessment}` |
| GET (public), POST | `/proposals/[id]` | Detail with legitimacy checks; `{action: tally\|withdraw}` |
| POST | `/proposals/[id]/comments` | `{kind: objection\|support\|minority_opinion\|impact_note\|response\|comment, body, respondsTo?}` |
| POST | `/proposals/[id]/votes` | `{choice: yes\|no\|abstain}`; a later vote replaces an earlier one and both are recorded |
| POST | `/proposals/[id]/appeals` | Appeal a decision; this reopens deliberation |
| POST | `/appeals/[id]/resolve` | Resolved by a third member |
| GET (public) | `/public/works` | Public works only |


**Phase 2 endpoints:**

| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/works/[id]/attributions` | List; add `{relation, holderHandle \| holderEntityId \| holderLabel, description, basis, ruleReference?, msoiInterval?}` |
| POST | `/attributions/[id]` | `{action:"withdraw"}` |
| GET, POST | `/works/[id]/relation-claims` | List; add `{toWorkId, aspect, basis}` |
| GET | `/evidence/[id]/facets` | The six evidence facets |
| GET, POST | `/me/measurements` | History; POST computes and stores a dated snapshot |
| GET | `/me/participations` | Own participation history with events |
| GET, POST | `/audits` | Visible audits and audits that need reviewers (concern and dates only); open a draft `{concern, workId?, respondent…?, summary, ghostConditions[]}` |
| GET, POST | `/audits/[id]` | Detail by role; `{action: start_review\|withdraw\|consent_publication\|publish\|close}` |
| POST | `/audits/[id]/reviewers` | Join `{coiDeclared, coiStatement?}` or `{action:"recuse"}` |
| POST | `/audits/[id]/items` | `{kind, aspect?, findingStatus?, evidenceLevel?, body, respondsTo?}` |
| GET, POST | `/opportunities` | List with formal and actual availability; offer one |
| POST | `/opportunities/[id]` | Provider: `{action: pause\|reopen\|close}` |
| POST | `/opportunities/[id]/join` | `{path: eligibility\|guarantee\|assistance, guaranteeId?, assistantHandle?}`; also rejoin |
| POST | `/participations/[id]` | `{action: activate\|pause\|resume\|leave\|decline, note?}` |
| GET, POST | `/guarantees` | List with state and load; ask `{kind, purpose, scope, days, opportunityId?}` |
| POST | `/guarantees/[id]` | Beneficiary: `{action:"revoke"}` |
| POST | `/guarantees/[id]/pledges` | `{commitment, hoursPerMonth?, replacesId?}` |
| POST | `/pledges/[id]/withdraw` | `{reason}`; effective after notice |
| GET, POST | `/rdt` | Own view; add an observation about yourself |
| GET | `/rdt/[handle]` | Another member's shared observations only |
| GET, POST | `/simulations` | Stored runs; run `{seeds, researchers, periods, sweep}` on the server |
| GET, POST | `/invitations` | Own invitations; create one (code returned once, stored as a hash) |
| GET | `/transparency` | Signup mode, admin count, privilege log, ledger head, limits |
| GET (public) | `/params` | Parameters in force and where each comes from |

`/signup` now takes `inviteCode`. `RCS_SIGNUP` is `invite` (default), `open` (refused in production) or `closed`.

**RCS error codes:**

| Status | Codes |
|---|---|
| 400 | `reason_required`, `use_join` |
| 403 | `rcs_members_only`, `no_profile`, `owner_only`, `claimant_only`, `parties_only`, `claim_own_contribution_only`, `claim_own_attribution_only`, `supersede_own_evidence_only`, `signup_closed`, `invitation_required`, `account_too_new`, `not_allowed_for_role`, `active_reviewer_only`, `claimant_or_independent_reviewer`, `correct_own_items_only`, `own_work_only` |
| 404 | `not_found`, `contribution_not_found`, `contributor_not_found`, `entity_not_found`, `comment_not_found`, `rule_not_found`, `nothing_to_correct`, `holder_not_found`, `respondent_not_found`, `item_not_found`, `opportunity_not_found`, `guarantee_not_found` |
| 409 | `already_resolved`, `bad_state`, `not_appealable`, `proposal_already_open`, `proposal_closed`, `request_closed`, `rule_exists`, `window_open`, `invalid_transition`, `not_available`, `already_participating`, `audit_closed`, `guarantee_closed`, `publication_conditions_unmet`, `start_review_first` |
| 422 | `ai_is_usage_not_contribution`, `cannot_answer_own_objection`, `not_an_ai_system`, `resolver_not_independent`, `self_confirmation`, `target_not_in_work`, `use_correction`, `params_out_of_bounds`, `criteria_not_met` (with the other open paths), `guarantee_not_effective`, `guarantee_required`, `guarantee_for_other_opportunity`, `guarantee_too_long`, `assistant_required`, `assistant_invalid`, `path_not_accepted`, `pledge_limit`, `self_guarantee`, `self_respondent`, `party_cannot_review`, `objections_concern_findings`, `decides_objections_only`, `responds_to_required`, `same_work`, `closes_in_past`, `invitation_invalid` |
| 429 | `rate_limited`, `invite_limit` |

## 5. Running it on a Mac

You need Node 24, `brew install postgresql@17`, and `.env.local` (copy `.env.example`, then set `DATABASE_URL` and a `DEMO_PASSWORD` of 12 or more characters).

```bash
./scripts/start-local.sh --seed
```

This starts the project database in `.pgdata` on port 54329, applies the schema, loads the fictional demo data, builds, and serves the app at http://localhost:3020/en/rcs.

- Run it without `--seed` on later starts.
- Use `--dev` to run the dev server instead.
- `npm run db:stop` stops the database.

The fictional researchers are `aiko-sato@demo.cscs.test`, `marcus-lee@…`, `nadia-k@…`, `tomas-r@…`, `lena-ward@…` and `oskar-b@…`. They all use `DEMO_PASSWORD`. Log in at `/en/login`.

Signup is by invitation: sign in as a demo researcher, create a code on *Security and Transparency*, then use it on the join page. For local experiments only, `RCS_SIGNUP=open` in `.env.local` turns invitations off (ignored in production). The Phase 2 seed is added to an existing demo database the next time `npm run db:seed:rcs` runs.

Tests: `npm test`. This resets the `cscs_access_test` database; the PostgreSQL 17 binaries must come first on `PATH`.

## 6. Publishing on the web later (not done)

Nothing here has been deployed, merged into `main` or pushed, and no paid or cloud service has been signed up for. Before RCS is opened to real researchers:

1. Get legal review of the privacy terms for research records and audits (cross-border data, deletion, retention, defamation risk of audit claims). Name the data controller.
2. Add email verification. Keep `RCS_SIGNUP=invite` (or `closed`).
3. Choose a managed PostgreSQL with encrypted backups and a stated retention period; publish that period. Run `db/schema.sql` unchanged. Do **not** run the demo seeds on a public database.
4. Deploy as in [DEPLOY.md](DEPLOY.md), behind a proxy that sets `X-Forwarded-For`, so per-address rate limits work.
5. If independent timestamps should count, implement token verification (RFC 3161 or OpenTimestamps).
6. Have people outside the project review the founding rules (VER-1, CREDIT-1, GUAR-1, OPP-1, AUDIT-1 and their parameters) and the audit procedure before real members use them.
7. Test with real users, including screen-reader users, and run a third-party security review.

Each paid step needs explicit approval first.

## 7. Verification results (7 December 2026)

**Tests: 199 of 199 pass** (`npx vitest run`, 11 files).

- **Regression baseline:** the 135 Phase 1 tests all pass. One expectation was changed on purpose: a member with no participations now has `opportunity_access` = `not_assessed` instead of `not_measured`, because the dimension is now measured.
- **Phase 2 integration (40 tests):** non-human causal contribution; the six relations staying separate (a supported causal relation gives no authorship); normative relations needing a rule; similarity not implying use or discovery; evidence facets and the unverified timestamp; measurements; a rule change taking effect in trial, earlier guarantees keeping their parameters, and revert; guarantees (independence, rings, cap, withdrawal notice and replacement, expiry); opportunities (formal vs actual, three paths, hold, lapse, rejoin, contributions kept); audits (privacy of drafts, reviewer independence, roles, publication conditions, objections); RDT (no exclusion from substitutability alone); security (invitation-only signup, rate limit, mass-assignment attempts, privilege log, ledger); account deletion with Phase 2 records; adversarial cases (verification ring, co-authors, probing private ids); the simulator run stored with its seeds.
- **Phase 2 unit tests:** MSOI intervals, parameter bounds and precedence, claim status, guarantee state, audit aspect summary and publication checks, RDT axes, measurement ratios, no score columns in any Phase 2 table, and simulator properties (determinism per seed, paired comparisons, no-benefit configuration).
- **Seed:** runs on an empty database and on an existing Phase 1 demo database; a second run changes nothing.

**Live checks** against the production build on localhost: every RCS screen returns 200 in English and Japanese for a signed-in demo member; the simulator was run from the Japanese screen and its table rendered; the work page with attributions was checked at 375 px.

**Not checked:** load, third-party penetration testing, physical phones, screen readers beyond labels and `sr-only` text.

## 8. Audits and verdict

| Audit | Result | Changes made because of it |
|---|---|---|
| Overall | All screens work on fictional data through DB, API and UI; the simulator runs from the UI and stores its runs. | Placeholder pages and the "Phase 2 — not implemented" labels removed; navigation updated. |
| Regression | 135/135 Phase 1 tests pass; one intended expectation change. Old ledger hashes stay valid after adding rule parameters. | Test files run in a fixed order; parameters are left out of the ledger hash when empty. |
| Theory consistency | Six relations never derived from each other; seven relation aspects verified separately; MSOI intervals as labels; ghost-work conditions and evidence levels in audits; RDT axes independent; no single score. Three source texts were missing (§1.1) and are not claimed as implemented. | Phase 1's invented MSOI scales and AI-as-usage-only rule replaced (§1.2). |
| Connection | Governance parameters reach verification, credit validity, guarantees, opportunities and audits; records store the parameters they were opened under; guarantees feed opportunity joins; participations feed `opportunity_access` and the RDT view. | `opportunity_access` measured; snapshots added to every Phase 2 record. |
| Security | Invitation-only signup, rate limits, strict schemas, privilege log, ledger for all record types, link-based conflict detection, private-by-default audits and RDT, honest timestamp and noai statements. Remaining gaps: heuristic independence, no timestamp verification, no email verification, a superuser can bypass triggers. | Account deletion and export extended to Phase 2; noai and backup statements added to the privacy and transparency pages. |
| Simulator | Results reported in both directions, with a no-benefit check and sweeps (§3.10). The model shows real costs: lower acquisition, collusion, burden concentration and drift under a simple majority. | Allocation, scarcity and supermajority sweeps and the lottery parameter added after the first runs showed rank allocation dominating. |

**Publication decision: CONDITIONAL GO — local research use only.**

- **Go** for local research, review and demonstrations with fictional data. The Phase 2 requirements are implemented and tested, and the build states what it does not do.
- **No public release** yet. The conditions in §6 (legal review, a named data controller, email verification, backups with a stated retention, outside review of the rules and the audit procedure) must be met first, and publication, merging into `main` and deployment each need explicit approval.
- Nothing found justified a **STOP**.
