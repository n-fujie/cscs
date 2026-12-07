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
| RCS not built: timestamp-token verification, external research infrastructure, automated similarity detection, any money | Not implemented |

See [docs/OPEN_ISSUES.md](docs/OPEN_ISSUES.md) for what is not done.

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
