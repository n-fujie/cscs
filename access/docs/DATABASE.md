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
| `mheg_assessments`, `mheg_items`, `mheg_findings` | MHEG (Book I Schedule C) | screening and fund decisions kept apart; high-impact determination with reasons; 12 named guarantees, each with criterion, responsible actor, evidence, challenge, finding (established / contradicted / unestablished) and next review; `mheg_findings` keeps every finding; three dated closing answers |
| `survey_responses` | Anonymous survey | no IP or account; date only; salted SHA-256 dedupe hash |
| `issue_reports` | Anonymous institutional-problem reports | only counts are public |
| `demo_requests` | Partnership/demo requests | consent timestamp; deleted after 1 year |

## Research Credit Sharing tables

`rcs_profiles`, `rcs_entities`, `rcs_works`, `rcs_work_versions`, `rcs_work_relations`, `rcs_contributions`, `rcs_ai_usage`, `rcs_evidence`, `rcs_ledger`, `rcs_verification_requests`, `rcs_verifications`, `rcs_verification_objections`, `rcs_credit_disputes`, `rcs_rule_versions`, `rcs_proposals`, `rcs_proposal_comments`, `rcs_votes`, `rcs_rule_appeals`.

- `rcs_evidence` is append-only (trigger `rcs_evidence_guard` allows only withdrawal fields to change); `rcs_ledger` cannot be updated or deleted (`rcs_ledger_guard`) and chains each entry's hash to the previous one.
- No table has a score, rank or total column (checked by a unit test). Credit dimensions are computed as states at read time.
- Versions store only a SHA-256 computed on the user's device (`hash_origin = 'client_local'`); no files.
- Phase 2 tables: `rcs_attributions`, `rcs_relation_claims`, `rcs_possession_checks`, `rcs_measurements`, `rcs_audits`, `rcs_audit_reviewers`, `rcs_audit_items` (append-only), `rcs_opportunities`, `rcs_participations`, `rcs_participation_events`, `rcs_guarantees`, `rcs_guarantee_pledges` (no money columns), `rcs_rdt_observations`, `rcs_simulation_runs`, `rcs_invitations` (code hashes only), `rcs_rate_limits`, `rcs_privilege_log` (append-only, filled by a trigger on `users`).
- `rcs_rule_versions.params` holds governed parameters; requests, guarantees, audits and opportunities store `params_snapshot`, so rule changes apply only to records opened afterwards.
- Database checks: normative attributions need a rule reference; MSOI intervals are MS0–MS10; a supported actual exclusion needs a documented event with a date.
- See [RCS.md](RCS.md).

## Phase 11 tables

- `ir_agents`, `ir_successions`, `ir_shapes`, `ir_criteria_changes`, `ir_responsibility`, `ir_capacity_checks`, `ir_challenge_tests`, `ir_equivalence`, `ir_declines`, `ir_individuation`, `ir_protections` — IROS (Book VII §5). Checks: an old pass never transfers; an expired responsibility keeps its record, gives a reason and has no present capacity; evaluator and model successions name both evaluators.
- `th_series`, `th_steps` — RDT / CDT / RSRS state transitions. No column refers to a person.
- `qa_relations`, `qa_substrate_runs` — MSOI relations and cross-substrate runs (append-only). Supported or contradicted relations need coupling, change test, rival, address domain and Sensitivity; MS9–MS10 hypothetical unless documented; quantum software runs are refused (they are classical simulations); biological runs need an ethics reference and are never executed here.
- `sch_documents`, `sch_versions` — Book I Schedules A and B; versions append-only, corrections need a reason; no signature or binding column.
- `ai_models` (+ `ai_suggestions.model_id`) — local models as IROS `ai_model` agents.
- Ledger record types added: `ir_*`, `qa_relation`, `qa_substrate_run`, `sch_version`.

## Extension

The case model is housing-specific only in its deadline kinds and wording. Employment, social security and finance can be added as new `kind` values and new deadline kinds without changing tenancy, audit, guarantees or governance.
