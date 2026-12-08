# API specification (v1)

All endpoints live under `/api/v1`, take and return JSON, and are implemented in `src/app/api/v1/**/route.ts`.

**Common rules**

- Mutations must come from the same origin (`Origin` or `Referer` host must equal `Host`), else `403 cross_origin`.
- Authenticated routes use the `cscs_session` cookie (httpOnly, SameSite=Lax, Secure in production, 8 h).
- Errors: `{ "error": "<code>", ... }`. Codes: `400 validation | invalid_json`, `401 unauthenticated`, `403 forbidden | org_only | self_approval | cross_origin`, `404 not_found`, `409 duplicate | version_conflict | invalid_transition | idempotency_mismatch | not_active`, `422 cap_exceeded | constraint | claim_exceeds_guarantee | enforcement_needs_decision`, `423 locked`, `500 internal` (no stack traces).

## Public

| Method | Path | Body / result |
|---|---|---|
| POST | `/auth/login` | `{email, password}` → sets cookie; `401 invalid`, `423 locked` |
| POST | `/auth/logout` | clears session |
| GET | `/auth/me` | current user (display name, role, organisation) |
| POST | `/survey` | `{token, consent:true, answers:{refusalCount 0-3, reasonGiven 0-2, factors[0-7], outcome 0-4, unnecessaryDocs 0-2, area?}}` → `201`; same device token → `409 duplicate` |
| GET | `/survey` | `{n, suppressed}` or `{n, dist}`; cells under 5 are `-1` |
| POST | `/reports` | `{token, kind, area?, body (10–2000)}` → `201` |
| GET | `/reports` | `{counts}` by kind (texts are never returned) |
| POST | `/demo-requests` | `{token, orgName, orgType, contactName, contactEmail, message?, consent:true}` → `201` |
| POST | `/appeal/draft` | `{lang, type, polish, fields}` → `{text, ai: not_requested|polished|unavailable|refused|failed, masked?}`; nothing stored |
| GET | `/research/metrics` | synthetic metrics + survey aggregate |
| GET | `/health` | `{status, db, ai}` |
| POST | `/maintenance/purge` | header `x-cron-secret` → deletes expired rows |

## Institutional (org members)

Roles: `org_admin` (everything in the org), `caseworker` (cases, deadlines, hold requests, costs, governance, MHEG), `viewer` (read only). `researcher` and `platform_admin` cannot reach case data.

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET/POST | `/org/cases` | read / write | create: `{refCode, screeningBody?, appliedOn?, refusedOn?, reasonStatus, refusalReason? (only when stated), reReview, appealType?}` |
| GET/PATCH/DELETE | `/org/cases/{id}` | read / write / admin | PATCH needs `version`; stale → `409 version_conflict` |
| POST | `/org/cases/{id}/stages` | write | `{version, stage, done}`; `material_access_restored_at` without move-in → `422` |
| POST | `/org/cases/{id}/deadlines` | write | `{kind, dueOn, note?}` |
| PATCH | `/org/deadlines/{id}` | write | `{outcome}` |
| POST | `/org/cases/{id}/holds` | write | `{propertyLabel, holdUntil}` |
| PATCH | `/org/holds/{id}` | admin (approve/reject), write (release) | requester cannot approve own |
| GET/POST | `/org/guarantors` | read / admin | `{name, capTotalYen, capPerCaseYen ≤ total, termMonths, reserveYen?}` |
| GET/POST | `/org/allocations` | read / admin | `{guarantorId, caseId, amountYen, termEnd, idempotencyKey}`; replay → `200` same id; over cap → `422 cap_exceeded` |
| PATCH | `/org/allocations/{id}` | admin | `{action:"release"}` or `{action:"claim", claimYen ≤ amount}` |
| GET/POST | `/org/costs` | read / write | Marx Machine record |
| GET/POST | `/org/governance` | read / write | returns `accepted` and `implemented` separately |
| POST | `/org/governance/{id}/steps` | write | `enforcement` before `decision` → `422` |
| GET/POST | `/org/mheg` | read / write | `{subject, decisionKind: screening\|fund_consequential, treatment?, decisionDate?, opportunity?, jurisdiction?, authority?}`; creates 12 guarantees, all `unestablished`; GET returns each record's `verdict` and finding `history` |
| POST | `/org/mheg/{id}/determination` | write | `{highImpact, reason}` (Schedule C high-impact condition) |
| PATCH | `/org/mheg/{id}` | write | `{conditionNo, basis, status: established\|contradicted\|unestablished, criterion?, responsible?, evidence?, evidenceChallenge?, nextReview?, note?}`; before a determination → `409 determine_high_impact_first`; not high-impact → `409 not_high_impact`; every finding is appended to the history |
| POST | `/org/mheg/{id}/closing` | write | `{question: access\|rule\|next, answer, answeredOn}`; an answered question → `409 already_answered` |
| GET/POST | `/org/members` | admin | add member with initial password (12+) |
| POST | `/org/members/invitations` | admin | `{email, displayName, role}`; the member gets an emailed link (7 days) and sets their own password; existing address → `409 email_taken` |
| POST | `/auth/password-reset` | public | `{email}` → always `202` (no account enumeration); per-client limit |
| POST | `/auth/password-reset/confirm` | public | `{token, password(12+)}` → `{kind: password_reset\|member_invite}`; every session of the account ends; used or expired → `422 token_invalid` |
| GET/POST | `/rcs/ai-assist` | member | local AI only (loopback endpoint); `{task: structure\|evidence_candidates\|contribution_candidates\|institution_compare, text, textB?, items?}` → unverified suggestion; not configured → `503 ai_unavailable` |
| PATCH | `/rcs/ai-assist/{id}` | member (own) | `{status: dismissed\|adopted, adoptedRef}`; adoption needs the reference of the real record |
| GET | `/org/audit` | admin | `?download=1` → attachment |
| GET | `/org/stats` | read | aggregates only |
| GET | `/platform/inbox` | platform_admin | demo requests and report texts |
| GET | `/health` | public | `{status, db, ai, mode, modeRequested, modeBlockers}` (Phase 10 service mode) |

## Native apps

The API is JSON over HTTPS with cookie sessions, so iOS/Android clients can use it as-is. Before release, add a token-based session (Authorization header) alongside cookies; the session table already stores only token hashes.

Research Credit Sharing endpoints (`/api/v1/rcs/**`) are specified in [RCS.md](RCS.md#4-api-apiv1rcs).
