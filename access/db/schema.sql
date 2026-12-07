-- CSCS Access — database schema (PostgreSQL 14+; also runs on Supabase).
-- Design rules (from the development brief):
--  * Data minimisation: no applicant names, IDs, bank or credit-report data are stored.
--    Cases carry a reference code only.
--  * Every institutional row carries org_id; every query is scoped by it.
--  * Every record says whether it is real or synthetic (data_kind).
--  * Collective guarantees are simulation-only in the MVP: data_kind is forced to 'synthetic'.
--  * Nothing here ranks or scores people.

create extension if not exists pgcrypto;

create table if not exists organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('housing_support','property_manager','guarantor','municipality','research','other')),
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  created_at timestamptz not null default now()
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  display_name text not null,
  role text not null check (role in ('platform_admin','researcher','org_admin','caseworker','viewer','rcs_member')),
  org_id uuid references organizations(id) on delete cascade,
  failed_logins int not null default 0,
  locked_until timestamptz,
  disabled boolean not null default false,
  created_at timestamptz not null default now(),
  constraint org_role_needs_org check (
    (role in ('org_admin','caseworker','viewer') and org_id is not null)
    or (role in ('platform_admin','researcher','rcs_member'))
  )
);

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user on sessions(user_id);

create table if not exists audit_logs (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor_user_id uuid references users(id) on delete set null,
  org_id uuid references organizations(id) on delete cascade,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists audit_org_at on audit_logs(org_id, at desc);

-- Cases: one housing-access case handled by an organisation.
create table if not exists cases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  ref_code text not null,
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  status text not null default 'open' check (status in ('open','housed','closed')),
  screening_body text,
  applied_on date,
  refused_on date,
  refusal_reason text,
  reason_status text not null default 'unknown' check (reason_status in ('stated','unknown','not_disclosed')),
  documents_requested text,
  re_review text not null default 'unknown' check (re_review in ('yes','no','unknown')),
  appeal_type text check (appeal_type in ('information_error','procedure','alternative_conditions','screening_rule')),
  correction_status text not null default 'none' check (correction_status in ('none','requested','corrected','rejected')),
  -- AI Legal Logic: five independent stages. A later stage never implies an earlier one is a remedy.
  evidence_submitted_at timestamptz,
  reason_acknowledged_at timestamptz,
  decision_revised_at timestamptz,
  remedy_executed_at timestamptz,
  material_access_restored_at timestamptz,
  moved_in_on date,
  retained_30 text not null default 'pending' check (retained_30 in ('pending','yes','no')),
  retained_90 text not null default 'pending' check (retained_90 in ('pending','yes','no')),
  version int not null default 1,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, ref_code),
  -- Material access is restored only when a person actually moved in.
  constraint restored_needs_move_in check (material_access_restored_at is null or moved_in_on is not null),
  constraint housed_needs_move_in check (status <> 'housed' or moved_in_on is not null)
);
create index if not exists cases_org on cases(org_id, updated_at desc);

-- Deadlines on the three clocks.
create table if not exists case_deadlines (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cases(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  kind text not null check (kind in ('eviction','application','re_review','property_hold','emergency_support','credit_update','other')),
  clock text not null check (clock in ('credit','system','bodily')),
  due_on date not null,
  outcome text not null default 'pending' check (outcome in ('pending','met','missed')),
  resolved_on date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists deadlines_case on case_deadlines(case_id);

create table if not exists case_events (
  id bigserial primary key,
  case_id uuid not null references cases(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  note text,
  actor_user_id uuid references users(id) on delete set null
);
create index if not exists events_case on case_events(case_id, at);

-- Requests to hold a property while screening or an appeal is under way.
create table if not exists property_holds (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cases(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  property_label text not null,
  hold_until date not null,
  status text not null default 'requested' check (status in ('requested','approved','rejected','released')),
  requested_by uuid references users(id) on delete set null,
  requested_at timestamptz not null default now(),
  decided_by uuid references users(id) on delete set null,
  decided_at timestamptz,
  constraint holder_not_self_approved check (decided_by is null or requested_by is null or decided_by <> requested_by)
);

-- Collective guarantees (simulation only in the MVP).
create table if not exists guarantors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  data_kind text not null default 'synthetic' check (data_kind = 'synthetic'),
  cap_total_yen bigint not null check (cap_total_yen > 0),
  cap_per_case_yen bigint not null check (cap_per_case_yen > 0),
  term_months int not null check (term_months between 1 and 120),
  reserve_yen bigint not null default 0 check (reserve_yen >= 0),
  created_at timestamptz not null default now()
);

create table if not exists guarantee_allocations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  guarantor_id uuid not null references guarantors(id) on delete cascade,
  case_id uuid not null references cases(id) on delete cascade,
  amount_yen bigint not null check (amount_yen > 0),
  term_end date not null,
  status text not null default 'active' check (status in ('active','released','claimed')),
  claim_yen bigint check (claim_yen is null or claim_yen >= 0),
  loss_split jsonb,
  idempotency_key text not null,
  data_kind text not null default 'synthetic' check (data_kind = 'synthetic'),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, idempotency_key)
);

-- The Marx Machine: who funded, who bore loss, who decided, who gained, new dependencies.
create table if not exists cost_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  case_id uuid references cases(id) on delete set null,
  kind text not null check (kind in ('funding','loss','fee','support','benefit')),
  amount_yen bigint not null check (amount_yen >= 0),
  provided_by text,
  borne_by text,
  benefited text,
  decision_holder text,
  new_dependency text,
  persistence_condition text,
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- The Arendt Machine: collective institutional change, step by step.
create table if not exists governance_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  title text not null,
  description text,
  category text not null check (category in ('repeated_refusal','unnecessary_document','rule_change','other')),
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists governance_steps (
  id bigserial primary key,
  item_id uuid not null references governance_items(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  stage text not null check (stage in ('proposal','objection','response','authorization','promise','decision','enforcement','repair')),
  note text,
  actor_label text,
  at timestamptz not null default now(),
  created_by uuid references users(id) on delete set null
);

-- MHEG: 12 minimum guarantee conditions. The condition texts are not yet supplied,
-- so items start as 'not_configured'. Basis separates law, contract and proposed norm.
create table if not exists mheg_assessments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  case_id uuid references cases(id) on delete set null,
  subject text not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists mheg_items (
  assessment_id uuid not null references mheg_assessments(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  condition_no int not null check (condition_no between 1 and 12),
  basis text not null default 'proposed_norm' check (basis in ('current_law','contract','proposed_norm')),
  status text not null default 'not_configured' check (status in ('met','not_met','unknown','not_configured')),
  note text,
  primary key (assessment_id, condition_no)
);

-- Anonymous public inputs. No IP address, no account, date only.
create table if not exists survey_responses (
  id uuid primary key default gen_random_uuid(),
  created_on date not null default current_date,
  dedupe_hash text not null unique,
  answers jsonb not null,
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  delete_after date not null default (current_date + interval '3 years')
);

create table if not exists issue_reports (
  id uuid primary key default gen_random_uuid(),
  created_on date not null default current_date,
  dedupe_hash text not null unique,
  kind text not null check (kind in ('repeated_refusal','unnecessary_document','rule_change','other')),
  area text,
  body text not null,
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  delete_after date not null default (current_date + interval '3 years')
);

create table if not exists demo_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  dedupe_hash text not null unique,
  org_name text not null,
  org_type text not null,
  contact_name text not null,
  contact_email text not null,
  message text,
  consent_at timestamptz not null,
  delete_after date not null default (current_date + interval '1 year')
);

-- ===========================================================================
-- CSCS Research Credit Sharing (RCS) — Phase 1
-- Design rules (see docs/RCS.md):
--  * No table stores a score, rank or composite rating of a person.
--  * A hash registration is a record of possession at a server time. It does not prove
--    authorship or priority on its own.
--  * Evidence is append-only. Every evidence row, file-hash version, verification and vote
--    is also written to rcs_ledger, a hash chain that lets anyone detect later edits.
--  * Evidence classes (original / third-party verification / party claim / AI inference)
--    and server time vs. independent timestamp are kept apart.
--  * Private records are visible only to their owner and named contributors.
--    The platform operator role has no read path to them in the application.
-- ===========================================================================

-- Existing databases: widen the role checks to allow rcs_member.
do $$ begin
  alter table users drop constraint if exists users_role_check;
  alter table users add constraint users_role_check check (role in ('platform_admin','researcher','org_admin','caseworker','viewer','rcs_member'));
  alter table users drop constraint if exists org_role_needs_org;
  alter table users add constraint org_role_needs_org check (
    (role in ('org_admin','caseworker','viewer') and org_id is not null)
    or (role in ('platform_admin','researcher','rcs_member')));
end $$;

create table if not exists rcs_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references users(id) on delete set null,
  handle text unique check (handle ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  display_name text not null,
  affiliation text,           -- optional, self-declared; never required to participate
  orcid text check (orcid ~ '^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$'),
  bio text,
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Non-member parties in the contribution graph.
create table if not exists rcs_entities (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('ai_system','institution','funder','facility')),
  name text not null,
  description text,
  created_by uuid references rcs_profiles(id) on delete set null,
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  created_at timestamptz not null default now()
);
create unique index if not exists rcs_entities_name on rcs_entities(kind, lower(name));

create table if not exists rcs_works (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references rcs_profiles(id) on delete cascade,
  kind text not null check (kind in ('paper','concept','theory','source_code','experimental_result','dataset','mathematical_model','product_design','patent_material','ai_collaboration')),
  title text not null,
  summary text,
  visibility text not null default 'private' check (visibility in ('private','members','public')),
  license text,
  external_url text,
  doi text,
  ai_training text not null default 'prohibited' check (ai_training in ('prohibited','permitted')),
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),  -- server registration time
  updated_at timestamptz not null default now()
);
create index if not exists rcs_works_owner on rcs_works(owner_id);

-- File hashes. Files never reach the server: the browser computes SHA-256 locally.
create table if not exists rcs_work_versions (
  id bigserial primary key,
  work_id uuid not null references rcs_works(id) on delete cascade,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  byte_size bigint check (byte_size >= 0),
  file_name text,
  hash_origin text not null default 'client_local' check (hash_origin in ('client_local')),
  note text,
  registered_by uuid references rcs_profiles(id) on delete set null,
  registered_at timestamptz not null default now(),
  unique (work_id, sha256)
);
create index if not exists rcs_versions_hash on rcs_work_versions(sha256);

create table if not exists rcs_work_relations (
  id bigserial primary key,
  from_work uuid not null references rcs_works(id) on delete cascade,
  to_work uuid not null references rcs_works(id) on delete cascade,
  relation text not null check (relation in ('builds_on','cites','independent_discovery','refutes','reproduces','extends')),
  note text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (from_work, to_work, relation),
  check (from_work <> to_work)
);

-- Human, institutional and financial contributions. AI use is recorded separately (rcs_ai_usage).
create table if not exists rcs_contributions (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references rcs_works(id) on delete cascade,
  contributor_profile_id uuid references rcs_profiles(id) on delete set null,
  contributor_entity_id uuid references rcs_entities(id) on delete cascade,
  contributor_label text,     -- a person who is not a member; free text, no account
  ctype text not null check (ctype in ('conceptual','experimental','computational','engineering','data','critical','financial','infrastructure','reproduction_verification')),
  description text not null,
  status text not null default 'claimed' check (status in ('claimed','confirmed','disputed','withdrawn')),
  claimed_by uuid references rcs_profiles(id) on delete set null,
  confirmed_by uuid references rcs_profiles(id) on delete set null,
  confirmed_at timestamptz,
  dispute_reason text,
  created_at timestamptz not null default now(),
  check (num_nonnulls(contributor_profile_id, contributor_entity_id, contributor_label) <= 1)
);
create index if not exists rcs_contrib_work on rcs_contributions(work_id);
create index if not exists rcs_contrib_profile on rcs_contributions(contributor_profile_id);

create table if not exists rcs_ai_usage (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references rcs_works(id) on delete cascade,
  entity_id uuid not null references rcs_entities(id) on delete cascade,
  purpose text not null,
  extent text not null check (extent in ('minor_assistance','substantial_assistance','generated_core_content')),
  recorded_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists rcs_evidence (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references rcs_works(id) on delete cascade,
  contribution_id uuid references rcs_contributions(id) on delete set null,
  owner_id uuid references rcs_profiles(id) on delete set null,
  evidence_class text not null check (evidence_class in ('original','third_party_verification','party_claim','ai_inference')),
  kind text not null check (kind in ('original_hash','public_record','doi','git_commit','experiment_log','signature','timestamp_proof','testimony','citation','license_record')),
  description text not null,
  sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
  reference text,              -- DOI, URL, commit id, …
  acquisition_path text not null,
  ts_authority text,           -- independent timestamp: as asserted by the submitter
  ts_value timestamptz,
  ts_token text,
  ts_checked boolean not null default false,  -- CSCS does not validate timestamp tokens in Phase 1
  visibility text not null default 'private' check (visibility in ('private','members','public')),
  supersedes_id uuid references rcs_evidence(id) on delete set null,
  withdrawn_at timestamptz,
  withdrawn_reason text,
  salt text not null,
  recorded_at timestamptz not null default now()   -- server time
);
create index if not exists rcs_evidence_work on rcs_evidence(work_id);

-- Append-only hash chain over record contents.
create table if not exists rcs_ledger (
  seq bigserial primary key,
  record_type text not null check (record_type in ('evidence','version','verification','vote','proposal','rule_version')),
  record_id text not null,
  content_hash text not null,
  prev_hash text not null,
  entry_hash text not null unique,
  at timestamptz not null default now(),
  record_deleted boolean not null default false
);
create index if not exists rcs_ledger_record on rcs_ledger(record_type, record_id);

-- Evidence content and the ledger cannot be edited; only withdrawal fields may change.
create or replace function rcs_evidence_guard() returns trigger language plpgsql as $$
begin
  if (new.work_id, new.contribution_id, new.owner_id, new.evidence_class, new.kind, new.description, new.sha256, new.reference,
      new.acquisition_path, new.ts_authority, new.ts_value, new.ts_token, new.visibility, new.supersedes_id, new.salt, new.recorded_at)
     is distinct from
     (old.work_id, old.contribution_id, old.owner_id, old.evidence_class, old.kind, old.description, old.sha256, old.reference,
      old.acquisition_path, old.ts_authority, old.ts_value, old.ts_token, old.visibility, old.supersedes_id, old.salt, old.recorded_at)
     and coalesce(current_setting('rcs.allow_erasure', true), '') <> 'on' then
    raise exception 'rcs_evidence is append-only' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists rcs_evidence_guard on rcs_evidence;
create trigger rcs_evidence_guard before update on rcs_evidence for each row execute function rcs_evidence_guard();

create or replace function rcs_ledger_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' or (new.seq, new.record_type, new.record_id, new.content_hash, new.prev_hash, new.entry_hash, new.at)
       is distinct from (old.seq, old.record_type, old.record_id, old.content_hash, old.prev_hash, old.entry_hash, old.at) then
    raise exception 'rcs_ledger is append-only' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists rcs_ledger_guard on rcs_ledger;
create trigger rcs_ledger_guard before update or delete on rcs_ledger for each row execute function rcs_ledger_guard();

create table if not exists rcs_verification_requests (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references rcs_works(id) on delete cascade,
  target_type text not null check (target_type in ('work','evidence','contribution')),
  target_id uuid not null,
  kind text not null check (kind in ('reproduction','authenticity','contribution_confirmation','counterevidence')),
  question text not null,
  requested_by uuid references rcs_profiles(id) on delete set null,
  owner_response text,
  owner_responded_at timestamptz,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);

create table if not exists rcs_verifications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references rcs_verification_requests(id) on delete cascade,
  verifier_id uuid references rcs_profiles(id) on delete set null,
  outcome text not null check (outcome in ('supports','does_not_support','inconclusive')),
  method text not null,
  coi_declared boolean not null,
  coi_statement text,
  independent boolean not null,
  independence_issues text[] not null default '{}',
  status text not null default 'active' check (status in ('active','withdrawn','corrected','excluded')),
  corrects_id uuid references rcs_verifications(id) on delete set null,
  status_reason text,
  created_at timestamptz not null default now(),
  check (not coi_declared or coi_statement is not null)
);
create unique index if not exists rcs_verif_one_active on rcs_verifications(request_id, verifier_id) where status = 'active';

create table if not exists rcs_verification_objections (
  id uuid primary key default gen_random_uuid(),
  verification_id uuid not null references rcs_verifications(id) on delete cascade,
  objector_id uuid references rcs_profiles(id) on delete set null,
  grounds text not null,
  status text not null default 'open' check (status in ('open','upheld','dismissed','withdrawn')),
  resolved_by uuid references rcs_profiles(id) on delete set null,
  resolution text,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

-- A researcher's objection to how a credit dimension describes them.
create table if not exists rcs_credit_disputes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references rcs_profiles(id) on delete cascade,
  dimension text not null check (dimension in ('evidence_integrity','contribution_verification','reproducibility','counterevidence_responsiveness','collective_reliability','opportunity_access','rule_revision_participation')),
  grounds text not null,
  status text not null default 'open' check (status in ('open','upheld','dismissed','withdrawn')),
  resolution text,
  created_at timestamptz not null default now()
);

-- Rule governance. A rule is a sequence of versions; nobody edits a version in place.
create table if not exists rcs_rule_versions (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[A-Z][A-Z0-9-]{1,30}$'),
  version int not null,
  title text not null,
  body text,                   -- null on a retirement version
  status text not null check (status in ('trial','active','superseded','retired','reverted')),
  proposal_id uuid,
  founding boolean not null default false,   -- seeded, never voted on
  effective_from timestamptz not null default now(),
  review_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (code, version)
);

create table if not exists rcs_proposals (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('amend','new','retire')),
  target_code text not null check (target_code ~ '^[A-Z][A-Z0-9-]{1,30}$'),
  title text not null,
  proposed_body text,
  reason text not null,
  impact_assessment text not null,
  proposer_id uuid references rcs_profiles(id) on delete set null,
  status text not null default 'deliberation' check (status in ('deliberation','trial','adopted','rejected','reverted','withdrawn')),
  deliberation_ends_at timestamptz not null,
  trial_until timestamptz,
  decision_record jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (kind = 'retire' or proposed_body is not null)
);

create table if not exists rcs_proposal_comments (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references rcs_proposals(id) on delete cascade,
  author_id uuid references rcs_profiles(id) on delete set null,
  kind text not null check (kind in ('objection','support','minority_opinion','impact_note','response','comment')),
  body text not null,
  responds_to uuid references rcs_proposal_comments(id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind <> 'response' or responds_to is not null)
);

create table if not exists rcs_votes (
  proposal_id uuid not null references rcs_proposals(id) on delete cascade,
  round smallint not null check (round in (1,2)),
  voter_id uuid not null references rcs_profiles(id) on delete cascade,
  choice text not null check (choice in ('yes','no','abstain')),
  created_at timestamptz not null default now(),
  primary key (proposal_id, round, voter_id)
);

create table if not exists rcs_rule_appeals (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references rcs_proposals(id) on delete cascade,
  appellant_id uuid references rcs_profiles(id) on delete set null,
  grounds text not null,
  status text not null default 'open' check (status in ('open','upheld','dismissed','withdrawn')),
  resolved_by uuid references rcs_profiles(id) on delete set null,
  resolution text,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
