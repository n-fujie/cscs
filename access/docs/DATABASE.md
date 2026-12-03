# Database design

Source of truth: [`db/schema.sql`](../db/schema.sql). Plain PostgreSQL; no ORM.

## Rules built into the schema

- **Data minimisation.** No applicant names, ID documents, bank accounts, credit-bureau reports or detailed debt data. Cases carry a reference code only. Individuals' screening records never reach the database at all (device storage).
- **Organisation separation.** Every institutional table has `org_id`; every query in `src/lib/repo/*` filters by the caller's organisation. Cross-organisation access returns 404.
- **Real vs synthetic.** `data_kind in ('real','synthetic')` on cases, costs, governance, survey and reports. Guarantors and allocations are constrained to `'synthetic'` (simulation only).
- **No scoring.** No table ranks or scores people.
- **A corrected score is not a restored life.** `correction_status` and `moved_in_on` are separate. Constraints: `material_access_restored_at` requires `moved_in_on`; `status = 'housed'` requires `moved_in_on`.
- **Retention.** `delete_after` on survey responses (3 years), issue reports (3 years), demo requests (1 year); audit logs pruned after 2 years; sessions expire after 8 hours. `POST /api/v1/maintenance/purge` deletes expired rows.

## Tables

| Table | Purpose | Notes |
|---|---|---|
| `organizations` | Tenants | `kind`, `data_kind` |
| `users` | Institutional and platform accounts | scrypt hash; lockout after 5 failures for 15 min; org roles need `org_id` |
| `sessions` | Login sessions | only the SHA-256 of the token is stored |
| `audit_logs` | Every mutation | actor, org, action, target, detail |
| `cases` | Housing-access cases | AI Legal Logic stages as 5 independent timestamps; `version` for optimistic concurrency |
| `case_deadlines` | Deadlines on the three clocks | `clock` derived from `kind`; outcome pending/met/missed |
| `case_events` | Case history | |
| `property_holds` | Hold requests and approvals | requester can never approve own request (constraint + check) |
| `guarantors` | Simulated guarantee pools | total and per-case caps; synthetic only |
| `guarantee_allocations` | Simulated allocations | `unique (org_id, idempotency_key)`; caps checked under row lock |
| `cost_records` | Marx Machine | who funded, bore loss, gained, decided; new dependencies; persistence conditions |
| `governance_items`, `governance_steps` | Arendt Machine | proposal → objection → response → authorization → promise → decision → enforcement → repair; enforcement requires a decision |
| `mheg_assessments`, `mheg_items` | MHEG structure | 12 items; `basis` separates current law, contract, proposed norm; texts not yet supplied |
| `survey_responses` | Anonymous survey | no IP or account; date only; salted SHA-256 dedupe hash |
| `issue_reports` | Anonymous institutional-problem reports | only counts are public |
| `demo_requests` | Partnership/demo requests | consent timestamp; deleted after 1 year |

## Extension

The case model is housing-specific only in its deadline kinds and wording. Employment, social security and finance can be added as new `kind` values and new deadline kinds without changing tenancy, audit, guarantees or governance.
