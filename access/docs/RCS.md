# CSCS — Research Credit Sharing System (Phase 1)

A research build inside CSCS Access. It lets researchers keep shared records of contribution evidence, have them verified by others, and govern the rules for evaluating them. It does **not** score researchers, rank them, or exclude anyone automatically.

All records in the demo are fictional. Nothing in this build detects real research misconduct or shows that the approach works socially.

- Pages: `/en/rcs` and `/ja/rcs` (English primary, Japanese switch)
- API: `/api/v1/rcs/**`
- Code: `src/lib/rcs/`, `src/app/[lang]/rcs/`, `src/app/api/v1/rcs/`, `src/components/rcs/`
- Schema: the `rcs_*` tables at the end of `db/schema.sql`

## 1. Sources and implementation decisions

**Sources used.** The papers this build relies on are those available on this machine:

- the integrated CSCS monograph (52 pages);
- *Recourse After Approval* (`../papers/recourse-after-approval.pdf`);
- the CSCS data model in the pa.lab project (`src/data/cscs.ts`: epistemic statuses, no score fields, recorded events).

The request mentioned "attached CSCS papers". No files were attached, so only the sources above were used.

**Where the sources disagree or are silent, these decisions were made (none are silent fixes):**

| Issue | Decision |
|---|---|
| The request asks for "credit indicators" per researcher. The monograph states CSCS needs no person-level composite ranking, and the pa.lab model has no score fields. | Credit is shown as seven **dimensions**, each a **state**: `not_measured`, `insufficient_evidence`, `pending`, `supported`, `disputed` or `expired`. Each state has a basis, a measured date, a valid-until date, what is missing, and any open dispute. There are no numbers, no totals, no ranking, and no column for any of these in the schema (a test checks this). |
| MSOI (multi-scale) and RDT are named in the request. Their full texts are not in the local papers. | MSOI is used only as a label: each dimension is tagged with the scale it belongs to (artifact, contribution, researcher, collective, institutional, infrastructure, longitudinal). Scales are never added together. RDT is followed as the pa.lab model describes it: events are recorded, not converted into a score. |
| "Ghost-workerization" and "data immortality ambition" are named, but the texts are not available here. | Implemented as concrete rules rather than theory: infrastructure, data, funding and reproduction work count as contributions; AI is recorded as **usage**, never as a contributor; data does not live forever (deletion is supported and recorded, and the build does not promise that copies held elsewhere are removed). |
| Live authority vs historical evidence (monograph) | When a credit state expires, it no longer counts as current. The underlying contribution record stays. |
| Expiry of evaluation rules | Founding rules are seeded, marked as founding, and expire. Adopted rules are reviewed after 365 days and expire after 730 days unless they are confirmed again. |

## 2. What is implemented (Phase 1) and what is not

| Screen | Status |
|---|---|
| Dashboard | Implemented |
| Research Registry: works, versions, local SHA-256, hash check, visibility, AI-training flag | Implemented |
| Evidence Vault: four evidence classes, append-only, withdraw/supersede, ledger check | Implemented |
| Contribution Graph: contributions, AI usage, relations between works | Implemented |
| Collective Verification: requests, independence checks, objections, third-party resolution | Implemented |
| Rule Governance (basic): proposals, deliberation, objections and responses, votes, trial, confirmation, appeals | Implemented |
| Researcher Profile: credit dimensions as states, disputes | Implemented |
| Privacy and Data Control: export (JSON/CSV), account deletion | Implemented |
| Utilization Audit | **Phase 2 — not implemented.** The page says so. |
| Research Opportunities | **Phase 2 — not implemented.** The page says so. |
| Collective Guarantees | **Phase 3 — not implemented.** The page says so. |

In the navigation, Phase 2 and 3 items use a dashed outline and a "not implemented" label. The `opportunity_access` dimension is always `not_measured`.

**Known limits of Phase 1:**

- **Independent timestamps** (`timestamp_proof`) are stored but not checked against the authority (`ts_checked = false`). Only server time is recorded as fact.
- **Files are never uploaded.** The browser computes the SHA-256 and only the hash is sent. A matching hash shows that someone held this exact file at the recorded server time; it does not prove authorship or priority. The page states this.
- **Independence rules** are heuristics: owner, contributor, requester, declared conflict of interest, reciprocal verification within 365 days, more than 3 verifications of the same person within 180 days, account younger than 14 days. Coordinated fake accounts with different affiliations can still get past them.
- **Similarity is not misuse.** There is no automatic similarity detection, and no AI or automatic process accuses a person, company or institution. "Independent discovery" is a symmetric relation, not an accusation.
- **No rate limiting** on RCS endpoints.
- **Deletion:** a database administrator can still read rows before deletion; backups are out of scope. Copies made by third parties cannot be recalled. A work can be deleted while it is under dispute; the dispute record keeps a ledger entry.
- Notifications and moderation are not built.

## 3. Core rules

- **Evidence is append-only.** A database trigger blocks changes except for withdrawal fields. Each record's content hash goes into `rcs_ledger`, a hash chain (each entry hashes the one before it) written under an advisory lock. `GET /api/v1/rcs/ledger/verify` walks the chain and reports `content_changed`, `not_in_ledger` or `erased_but_present`. Deletions add an `erased` entry instead of breaking the chain.
- **Evidence classes are kept apart:** original, third-party verification, party claim, AI inference. AI inference is never treated as verification.
- **A verification counts as "supported"** only with at least 2 independent verifiers from at least 2 affiliation groups. A single verifier gives `single_verifier_only`. Verifications with independence issues are shown but not counted.
- **Objections** to a verification are resolved by a third member who is neither party. An upheld objection excludes the verification.
- **Counterevidence requests** that the owner has not answered within 30 days lower `counterevidence_responsiveness` to `insufficient_evidence`. No one is blocked.
- **Contributions** need confirmation by someone other than the claimant. Non-owners can only claim their own contribution. AI systems cannot be contributors (`422 ai_is_usage_not_contribution`).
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

**RCS error codes:**

| Status | Codes |
|---|---|
| 400 | `reason_required` |
| 403 | `rcs_members_only`, `no_profile`, `owner_only`, `claimant_only`, `parties_only`, `claim_own_contribution_only`, `supersede_own_evidence_only`, `signup_closed` |
| 404 | `not_found`, `contribution_not_found`, `contributor_not_found`, `entity_not_found`, `comment_not_found`, `rule_not_found`, `nothing_to_correct` |
| 409 | `already_resolved`, `bad_state`, `not_appealable`, `proposal_already_open`, `proposal_closed`, `request_closed`, `rule_exists`, `window_open` |
| 422 | `ai_is_usage_not_contribution`, `cannot_answer_own_objection`, `not_an_ai_system`, `resolver_not_independent`, `self_confirmation`, `target_not_in_work`, `use_correction` |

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

Tests: `npm test`. This resets the `cscs_access_test` database; the PostgreSQL 17 binaries must come first on `PATH`.

## 6. Publishing on the web later (not done)

Nothing here has been deployed, and no paid or cloud service has been signed up for. Before RCS is opened to real researchers:

1. Get legal review of the privacy terms for research records, including cross-border data, deletion and retention. Name the data controller.
2. Add rate limiting to signup, verification and voting. Add email verification, and keep `RCS_SIGNUP=closed` until invitations exist.
3. Choose a managed PostgreSQL that stores backups encrypted and can delete them on schedule. Run `db/schema.sql`; it is plain PostgreSQL, so Neon or Supabase work unchanged.
4. Deploy the Next.js app as described in [DEPLOY.md](DEPLOY.md). Set `DATABASE_URL`, `DATABASE_SSL` and `RCS_SIGNUP`. Do **not** run the demo seeds on a public database.
5. If independent timestamps should count, add verification for them, such as RFC 3161 or OpenTimestamps.
6. Have someone outside the project review the founding rules before real members vote on them.

Each paid step needs explicit approval first.

## 7. Verification results (7 December 2026)

**Tests: 135 of 135 pass** (`npx vitest run`, 9 files). The RCS tests cover:

- Access: non-members, platform admins and other organisations cannot see RCS; private works stay hidden; CSRF (cross-origin requests) is blocked.
- Hashes: computed on the device; a match does not claim authorship.
- Tamper detection: a record changed with the trigger disabled is found, and a broken chain is found.
- Contributions: claim and confirm rules; AI is rejected as a contributor.
- Independent discovery is symmetric.
- Verification: independence (owner, contributor, conflict of interest, reciprocal, rotation, new account); "supported" needs 2 verifiers from 2 groups.
- Objections are resolved by a third party; counterevidence deadlines work.
- Credit: an expired state does not delete the contribution; low evidence does not block a researcher; credit can be disputed.
- Governance: the deliberation window, the unanswered-objection block, an appeal reopening deliberation, trial, revert, and no direct rule change.
- Privacy: export, CSV formula neutralisation, deletion with ledger erasure.
- There is no score column anywhere in the schema.

**Live checks** against the production build on localhost:

- Unauthenticated API calls return `401`.
- A cross-origin POST returns `403`.
- Unauthenticated pages redirect to `/rcs/join` without data in the HTML.
- `no-store` and `noindex, noai` headers are present.
- English and Japanese screens render.
- At 375 px wide, no page scrolls sideways (two overflows found during the check were fixed).

**Not checked:** load, penetration testing by a third party, physical phones, screen readers beyond labels and `sr-only` text.

## 8. Final audit and verdict

| Audit | Result |
|---|---|
| Overall | All eleven screens exist. Phase 1 screens work end to end on fictional data. Phase 2 and 3 screens are labelled as not implemented. |
| Regression | All existing Access tests still pass. Platform admins cannot reach RCS, and RCS members cannot reach organisation pages. The housing app is unchanged except for navigation links. |
| Paper consistency | No composite score anywhere. Live authority is kept apart from historical evidence. Data is minimised: no files, hashes only, deletion supported. The missing texts (RDT, MSOI, attachments) are listed in section 1, not filled in by guesswork. |
| Theory connection | Contribution types cover invisible labour (infrastructure, data, reproduction, critique). AI is recorded as usage. Rules expire and need confirmation. Minority opinions and appeals are kept. |
| Security | Server-side authorisation on every route, same-origin checks, append-only evidence with a hash-chain ledger, no secrets in the repository, `.env*` excluded. Gaps: no rate limiting; timestamps not verified; independence checks are heuristics. |
| Implementation | TypeScript and the build are clean. The schema migrates on an existing database. The seeds can be run again safely. |

**Verdict: CONDITIONAL GO.**

- **Go** for local research use and demonstrations with fictional data. All Phase 1 requirements are met and tested, and the build does not claim more than it does.
- **Not yet for public use with real researchers.** Section 6 lists the conditions: legal and privacy review, rate limiting with invited signup, a named data controller, and outside review of the founding rules.
- Nothing found justified a **STOP**.
