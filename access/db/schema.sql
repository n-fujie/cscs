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

-- MHEG: the twelve guarantees of Book I (Schedule C). Each starts unestablished; basis separates law,
-- contract and proposed norm. The Schedule C fields and finding history are added further down.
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
  status text not null default 'unestablished' check (status in ('established','contradicted','unestablished')),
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

-- ===========================================================================
-- Research Credit Sharing — Phase 2
--   Separate attribution relations, verifiable relation claims, measurements with
--   basis and period, utilization audits, non-monetary collective guarantees,
--   research opportunities, the Researcher Discard Threshold (three separate axes),
--   rules whose parameters the application actually reads, simulation runs,
--   invitations, rate limits and a privilege-change log.
--   Still no score, rank or composite column anywhere.
-- ===========================================================================

do $$ begin
  alter table rcs_entities drop constraint if exists rcs_entities_kind_check;
  alter table rcs_entities add constraint rcs_entities_kind_check check (kind in
    ('ai_system','institution','funder','facility','instrument','autonomous_lab','compute','biological_substrate'));
  alter table rcs_ledger drop constraint if exists rcs_ledger_record_type_check;
  alter table rcs_ledger add constraint rcs_ledger_record_type_check check (record_type in
    ('evidence','version','verification','vote','proposal','rule_version','attribution','relation_claim','audit_item','pledge','rdt_observation','participation')) not valid;
  alter table rcs_verification_requests drop constraint if exists rcs_verification_requests_target_type_check;
  alter table rcs_verification_requests add constraint rcs_verification_requests_target_type_check check (target_type in
    ('work','evidence','contribution','attribution','relation_claim'));
end $$;

-- Parameters a rule version sets, and the parameter values a request was opened under (no retroactive change).
alter table rcs_rule_versions add column if not exists params jsonb not null default '{}'::jsonb;
alter table rcs_proposals add column if not exists proposed_params jsonb not null default '{}'::jsonb;
alter table rcs_verification_requests add column if not exists params_snapshot jsonb;
alter table rcs_profiles add column if not exists invited_by uuid references rcs_profiles(id) on delete set null;

-- Six relations between a holder and a work, each recorded and verified on its own.
-- A causal contribution never implies authorship, responsibility, ownership or entitlement.
create table if not exists rcs_attributions (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references rcs_works(id) on delete cascade,
  relation text not null check (relation in ('causal','epistemic','legal_authorship','responsibility','ownership','economic_entitlement')),
  holder_profile_id uuid references rcs_profiles(id) on delete set null,
  holder_entity_id uuid references rcs_entities(id) on delete cascade,
  holder_label text,
  description text not null,
  basis text not null,                 -- evidence for this relation only
  rule_reference text,                 -- law, contract or institutional rule (required for the four normative relations)
  msoi_interval text check (msoi_interval ~ '^MS([0-9]|10)$'),  -- optional, removable label
  status text not null default 'claimed' check (status in ('claimed','withdrawn')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(holder_profile_id, holder_entity_id, holder_label) = 1),
  check (relation in ('causal','epistemic') or rule_reference is not null)
);
create index if not exists rcs_attr_work on rcs_attributions(work_id);

-- Similarity is not use. Each aspect of a relation between two works is a separate claim.
create table if not exists rcs_relation_claims (
  id uuid primary key default gen_random_uuid(),
  from_work uuid not null references rcs_works(id) on delete cascade,
  to_work uuid not null references rcs_works(id) on delete cascade,
  aspect text not null check (aspect in ('similarity','priority','accessibility','actual_access','independent_discovery','causal_dependence','actual_use')),
  basis text not null,
  asserted_by uuid references rcs_profiles(id) on delete set null,
  status text not null default 'claimed' check (status in ('claimed','withdrawn')),
  created_at timestamptz not null default now(),
  check (from_work <> to_work)
);

-- A member presenting a file whose hash matched: evidence of holding at that time, nothing more.
create table if not exists rcs_possession_checks (
  id bigserial primary key,
  work_id uuid not null references rcs_works(id) on delete cascade,
  profile_id uuid references rcs_profiles(id) on delete set null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  matched boolean not null,
  checked_at timestamptz not null default now()
);

-- Individual measurements. Each has a subject, a method, a period and its basis; they are never combined.
create table if not exists rcs_measurements (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null check (subject_type in ('profile','work')),
  subject_id uuid not null,
  metric text not null check (metric in ('reproduction_support_ratio','independent_verifications_given','verification_exclusion_ratio','counterevidence_median_response_days','confirmed_contributions')),
  numerator numeric,
  denominator numeric,
  value numeric,                        -- null when the denominator is zero: not measured, not zero
  unit text not null,
  period_start timestamptz not null,
  period_end timestamptz not null,
  method text not null,
  basis jsonb not null default '[]'::jsonb,
  computed_at timestamptz not null default now(),
  check (period_end > period_start)
);
create index if not exists rcs_meas_subject on rcs_measurements(subject_type, subject_id, metric, computed_at desc);

-- Utilization audit: was research used, appropriated, its contributors made invisible, or a researcher excluded?
-- Claims stay private to the claimant, reviewers and (once review starts) a member respondent until findings are published.
create table if not exists rcs_audits (
  id uuid primary key default gen_random_uuid(),
  claimant_id uuid references rcs_profiles(id) on delete set null,
  work_id uuid references rcs_works(id) on delete set null,
  concern text not null check (concern in ('uncredited_use','appropriation','contribution_erasure','exclusion')),
  respondent_profile_id uuid references rcs_profiles(id) on delete set null,
  respondent_entity_id uuid references rcs_entities(id) on delete set null,
  respondent_label text,
  summary text not null,
  ghost_conditions text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','under_review','findings_recorded','published','withdrawn','closed')),
  review_started_at timestamptz,
  respondent_deadline timestamptz,
  claimant_consents_publication boolean not null default false,
  params_snapshot jsonb,
  created_at timestamptz not null default now(),
  check (ghost_conditions <@ array['institutional_capture','productive_integration','purpose_asymmetry','control_deficit','return_deficit','bargaining_deficit']::text[])
);

create table if not exists rcs_audit_reviewers (
  audit_id uuid not null references rcs_audits(id) on delete cascade,
  reviewer_id uuid not null references rcs_profiles(id) on delete cascade,
  coi_declared boolean not null,
  coi_statement text,
  independent boolean not null,
  independence_issues text[] not null default '{}',
  status text not null default 'active' check (status in ('active','recused')),
  joined_at timestamptz not null default now(),
  primary key (audit_id, reviewer_id),
  check (not coi_declared or coi_statement is not null)
);

-- Append-only items: evidence, counterevidence, responses, corrections, withdrawals, findings, objections.
create table if not exists rcs_audit_items (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references rcs_audits(id) on delete cascade,
  author_id uuid references rcs_profiles(id) on delete set null,
  kind text not null check (kind in ('evidence','counterevidence','response','correction','withdrawal','finding','objection','objection_decision')),
  aspect text check (aspect in ('similarity','priority','accessibility','actual_access','independent_discovery','causal_dependence','actual_use','attribution','return','exclusion_event')),
  finding_status text check (finding_status in ('supported','contradicted','unresolved','not_observed','not_applicable')),
  evidence_level text check (evidence_level in ('A_documented','B_structural_inference','C_withheld')),
  body text not null,
  responds_to uuid references rcs_audit_items(id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind <> 'finding' or (aspect is not null and finding_status is not null and evidence_level is not null))
);
create index if not exists rcs_audit_items_audit on rcs_audit_items(audit_id, created_at);

-- Research opportunities. Formal eligibility and actual availability are stored and shown separately.
create table if not exists rcs_opportunities (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('instrument_time','compute','dataset_access','collaboration','review_slot','mentoring')),
  title text not null,
  description text not null,
  provider_id uuid references rcs_profiles(id) on delete set null,
  provider_entity_id uuid references rcs_entities(id) on delete set null,
  capacity int not null check (capacity between 1 and 1000),
  required_states jsonb not null default '[]'::jsonb,   -- formal eligibility: credit dimensions that must be "established"
  accepts_guarantee boolean not null default true,
  accepts_assistance boolean not null default true,
  access_conditions text,              -- what actual use needs (location, hours, equipment, language)
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,      -- D: the last time the opportunity can still be secured
  status text not null default 'open' check (status in ('open','paused','closed')),
  params_snapshot jsonb,
  data_kind text not null default 'real' check (data_kind in ('real','synthetic')),
  created_at timestamptz not null default now(),
  check (closes_at > opens_at)
);

create table if not exists rcs_participations (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references rcs_opportunities(id) on delete cascade,
  profile_id uuid not null references rcs_profiles(id) on delete cascade,
  path text not null check (path in ('eligibility','guarantee','assistance')),
  guarantee_id uuid,
  assisted_by uuid references rcs_profiles(id) on delete set null,
  status text not null check (status in ('reserved','active','paused','left','declined')),
  hold_until timestamptz,              -- a reservation or pause keeps the place until this time
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (opportunity_id, profile_id)
);

create table if not exists rcs_participation_events (
  id bigserial primary key,
  participation_id uuid not null references rcs_participations(id) on delete cascade,
  actor_id uuid references rcs_profiles(id) on delete set null,
  from_status text,
  to_status text not null,
  note text,
  at timestamptz not null default now()
);

-- Collective guarantees: non-monetary by construction (no amount, fee or currency column exists).
create table if not exists rcs_guarantees (
  id uuid primary key default gen_random_uuid(),
  beneficiary_id uuid not null references rcs_profiles(id) on delete cascade,
  opportunity_id uuid references rcs_opportunities(id) on delete set null,
  kind text not null check (kind in ('endorsement','resource','verification_support')),
  purpose text not null,
  scope text not null,                 -- what the guarantors answer for, and what they do not
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'open' check (status in ('open','revoked','closed')),
  params_snapshot jsonb not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (expires_at > starts_at)
);

create table if not exists rcs_guarantee_pledges (
  id uuid primary key default gen_random_uuid(),
  guarantee_id uuid not null references rcs_guarantees(id) on delete cascade,
  guarantor_id uuid not null references rcs_profiles(id) on delete cascade,
  commitment text not null,
  hours_per_month int check (hours_per_month between 0 and 160),
  status text not null default 'active' check (status in ('active','withdrawing','withdrawn')),
  replaces_id uuid references rcs_guarantee_pledges(id) on delete set null,
  independence_issues text[] not null default '{}',
  withdraw_reason text,
  withdraw_effective_at timestamptz,   -- withdrawal takes effect after notice, so a beneficiary is not dropped at once
  created_at timestamptz not null default now()
);
create unique index if not exists rcs_pledge_one_active on rcs_guarantee_pledges(guarantee_id, guarantor_id) where status <> 'withdrawn';

-- Researcher Discard Threshold: three axes, recorded separately. Substitutability never establishes exclusion.
create table if not exists rcs_rdt_observations (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references rcs_profiles(id) on delete cascade,
  axis text not null check (axis in ('technical_substitutability','economic_incentive','actual_exclusion')),
  context text not null,               -- the task, role or opportunity concerned
  institution text,
  status text not null check (status in ('supported','contradicted','unresolved','not_observed','not_applicable')),
  evidence_level text not null check (evidence_level in ('A_documented','B_structural_inference','C_withheld')),
  description text not null,
  stated_reason text,                  -- for exclusion events: the reason the institution gave, if any
  occurred_at timestamptz,
  recorded_by uuid references rcs_profiles(id) on delete set null,
  visibility text not null default 'private' check (visibility in ('private','members')),
  created_at timestamptz not null default now(),
  check (axis <> 'actual_exclusion' or status <> 'supported' or (evidence_level = 'A_documented' and occurred_at is not null))
);

-- Institutional comparison simulator: synthetic runs, stored with configuration and seeds.
create table if not exists rcs_simulation_runs (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references rcs_profiles(id) on delete set null,
  model_version text not null,
  config jsonb not null,
  seeds int[] not null,
  results jsonb not null,
  created_at timestamptz not null default now()
);

-- Invitation-only registration. Codes are stored hashed.
create table if not exists rcs_invitations (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  inviter_id uuid references rcs_profiles(id) on delete set null,
  note text,
  expires_at timestamptz not null,
  used_by uuid references rcs_profiles(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- Fixed-window request counters (shared by every app instance using the database).
create table if not exists rcs_rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);

-- Any change of role or disabled state touching platform_admin or rcs_member is logged by the database itself.
create table if not exists rcs_privilege_log (
  id bigserial primary key,
  user_id uuid,
  old_role text,
  new_role text,
  old_disabled boolean,
  new_disabled boolean,
  db_user text not null default current_user,
  at timestamptz not null default now()
);
create or replace function rcs_privilege_watch() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.role in ('platform_admin','rcs_member') then
      insert into rcs_privilege_log (user_id, old_role, new_role, old_disabled, new_disabled) values (new.id, null, new.role, null, new.disabled);
    end if;
  elsif (old.role is distinct from new.role or old.disabled is distinct from new.disabled)
        and (old.role in ('platform_admin','rcs_member') or new.role in ('platform_admin','rcs_member')) then
    insert into rcs_privilege_log (user_id, old_role, new_role, old_disabled, new_disabled) values (new.id, old.role, new.role, old.disabled, new.disabled);
  end if;
  return new;
end $$;
drop trigger if exists rcs_privilege_watch on users;
create trigger rcs_privilege_watch after insert or update on users for each row execute function rcs_privilege_watch();
create or replace function rcs_privilege_log_guard() returns trigger language plpgsql as $$
begin raise exception 'rcs_privilege_log is append-only' using errcode = '23514'; end $$;
drop trigger if exists rcs_privilege_log_guard on rcs_privilege_log;
create trigger rcs_privilege_log_guard before update or delete on rcs_privilege_log for each row execute function rcs_privilege_log_guard();

-- Audit items are append-only as well.
create or replace function rcs_audit_items_guard() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('rcs.allow_erasure', true), '') <> 'on' then
    raise exception 'rcs_audit_items is append-only' using errcode = '23514';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists rcs_audit_items_guard on rcs_audit_items;
create trigger rcs_audit_items_guard before update or delete on rcs_audit_items for each row execute function rcs_audit_items_guard();

-- ===========================================================================
-- Research Credit Sharing — Phase 2.1: institutional self-revision and closed-beta readiness
-- ===========================================================================

-- MSOI annotations (Fujie, Multiscale Operational-Shape Index, 27 Nov 2026, §§3–5): an annotation is a
-- relation between a source record, an inquiry question, a reference target with its boundary and zero or
-- more interval identifiers. It is distinct from the source and never changes it. "No useful label",
-- "unresolved" and "not applicable" are separate statuses; a missing annotation is simply no row.
create table if not exists rcs_msoi_annotations (
  id uuid primary key default gen_random_uuid(),
  source_kind text not null check (source_kind in ('work','evidence','attribution','relation_claim')),
  source_id uuid not null,
  question text not null,
  target text not null,
  target_boundary text not null,       -- included and excluded elements; selection rationale
  vocabulary text not null default 'MSOI-2026-11-27',
  labels text[] not null default '{}' check (labels <@ array['MS0','MS1','MS2','MS3','MS4','MS5','MS6','MS7','MS8','MS9','MS10']),
  primary_label text,
  status text not null check (status in ('assigned','no_useful_label','unresolved','not_applicable')),
  basis text,
  alternatives text[] not null default '{}',
  confidence text check (confidence in ('low','medium','high')),   -- suitability of the label, not truth of the target claim
  blind boolean not null default false, -- made without having viewed others' labels for this source
  annotator_id uuid references rcs_profiles(id) on delete set null,
  supersedes_id uuid references rcs_msoi_annotations(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((status = 'assigned') = (cardinality(labels) > 0)),
  check (primary_label is null or primary_label = any(labels)),
  check (status <> 'assigned' or basis is not null)
);
create index if not exists rcs_msoi_source on rcs_msoi_annotations(source_kind, source_id);

-- Who has looked at other annotators' labels on a source (an annotation made afterwards is not blind).
create table if not exists rcs_msoi_views (
  profile_id uuid not null references rcs_profiles(id) on delete cascade,
  source_kind text not null,
  source_id uuid not null,
  at timestamptz not null default now(),
  primary key (profile_id, source_kind, source_id)
);

-- Typed links between annotations (MSOI §5). A link is itself a claim; adjacent indices establish nothing.
-- An untested link is unresolved; a supported or contradicted link needs the test and its detection limit.
create table if not exists rcs_msoi_links (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references rcs_msoi_annotations(id) on delete cascade,
  to_id uuid not null references rcs_msoi_annotations(id) on delete cascade,
  relation text not null check (relation in ('constitution','signal_transmission','causal_contribution','representation','normative_qualification','institutional_execution')),
  temporal_order text not null default 'unknown' check (temporal_order in ('from_first','to_first','overlapping','unknown')),
  inference_direction text not null default 'unknown' check (inference_direction in ('from_to','to_from','both','none','unknown')),
  material_influence text not null default 'unknown' check (material_influence in ('from_to','to_from','both','none','unknown')),
  authorization_direction text not null default 'unknown' check (authorization_direction in ('from_to','to_from','both','none','unknown')),
  status text not null default 'unresolved' check (status in ('supported','contradicted','unresolved','not_observed','not_applicable')),
  test_description text,
  detection_limit text,
  evidence text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_id <> to_id),
  check (status not in ('supported','contradicted') or (test_description is not null and detection_limit is not null))
);

create or replace function rcs_msoi_guard() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('rcs.allow_erasure', true), '') <> 'on' then
    raise exception '% is append-only: add a superseding record instead', tg_table_name using errcode = '23514';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists rcs_msoi_annotations_guard on rcs_msoi_annotations;
create trigger rcs_msoi_annotations_guard before update or delete on rcs_msoi_annotations for each row execute function rcs_msoi_guard();

-- Guarantor protection: what the guarantor actually gives, recorded separately and by the guarantor.
create table if not exists rcs_guarantor_activity (
  id uuid primary key default gen_random_uuid(),
  pledge_id uuid not null references rcs_guarantee_pledges(id) on delete cascade,
  guarantor_id uuid not null references rcs_profiles(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  hours numeric(6,1) not null default 0 check (hours between 0 and 744),
  resources text,                      -- non-monetary: instrument time, data, equipment, space
  resource_units numeric(8,1) check (resource_units >= 0),
  verification_tasks int not null default 0 check (verification_tasks between 0 and 1000),
  note text,
  acknowledged_at timestamptz,         -- the beneficiary acknowledges the work (recognition)
  acknowledged_note text,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);
create index if not exists rcs_gact_guarantor on rcs_guarantor_activity(guarantor_id, period_start);
alter table rcs_profiles add column if not exists guarantor_resting_until timestamptz;

-- Opportunity allocation: time-limited holding, reserved newcomer places, a cap on guarantee places,
-- first-come or lottery allocation, and recorded capacity changes.
alter table rcs_opportunities add column if not exists term_days int check (term_days between 1 and 3650);
alter table rcs_opportunities add column if not exists newcomer_places int not null default 0 check (newcomer_places >= 0);
alter table rcs_opportunities add column if not exists guarantee_places int check (guarantee_places >= 0);
alter table rcs_opportunities add column if not exists allocation text not null default 'first_come' check (allocation in ('first_come','lottery'));
alter table rcs_participations add column if not exists active_until timestamptz;
alter table rcs_participations add column if not exists newcomer boolean not null default false;
do $$ begin
  alter table rcs_participations drop constraint if exists rcs_participations_status_check;
  alter table rcs_participations add constraint rcs_participations_status_check check (status in ('applied','reserved','active','paused','left','declined','not_drawn'));
end $$;
create table if not exists rcs_opportunity_draws (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references rcs_opportunities(id) on delete cascade,
  seed text not null,                  -- published with the result, so anyone can recompute the order
  places int not null,
  order_ids uuid[] not null,
  drawn_ids uuid[] not null,
  drawn_by uuid references rcs_profiles(id) on delete set null,
  at timestamptz not null default now()
);
create table if not exists rcs_capacity_changes (
  id bigserial primary key,
  opportunity_id uuid not null references rcs_opportunities(id) on delete cascade,
  from_capacity int not null,
  to_capacity int not null,
  reason text not null,
  changed_by uuid references rcs_profiles(id) on delete set null,
  at timestamptz not null default now()
);

-- Dependencies of research production (kept separate from RDT). Lower dependence on an owner's decision is
-- recorded apart from whether the material resource is still needed: one never implies the other.
create table if not exists rcs_dependencies (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references rcs_profiles(id) on delete cascade,
  work_id uuid references rcs_works(id) on delete set null,
  resource_kind text not null check (resource_kind in ('material','compute','equipment','facility','data','energy','institution','funding_owner','platform_owner')),
  provider text,
  description text not null,
  material_need text not null check (material_need in ('needed','reduced','not_needed','unknown')),
  owner_dependence text not null check (owner_dependence in ('owner_decides','negotiated','shared_governance','self_governed','not_applicable','unknown')),
  substitutes text,
  evidence_level text not null check (evidence_level in ('A_documented','B_structural_inference','C_withheld')),
  visibility text not null default 'private' check (visibility in ('private','members')),
  observed_at date,
  created_at timestamptz not null default now()
);

-- Independent timestamp tokens: what was checked, separately from what was asserted.
alter table rcs_evidence add column if not exists ts_check_status text not null default 'not_checked'
  check (ts_check_status in ('not_checked','imprint_matches','imprint_mismatch','unparseable','signature_verified','signature_failed'));
alter table rcs_evidence add column if not exists ts_check_detail jsonb;
alter table rcs_evidence add column if not exists ts_checked_at timestamptz;

-- Governance: a voter may declare being directly affected; adoption then also needs the affected voters' consent.
alter table rcs_votes add column if not exists affected boolean not null default false;

-- Closed beta: email verification, consent, sessions.
alter table users add column if not exists email_verified_at timestamptz;
create table if not exists rcs_email_tokens (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  purpose text not null check (purpose in ('verify_email')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
-- No mail provider is connected. Messages wait here; the operator delivers them by hand (npm run outbox).
create table if not exists rcs_outbox (
  id bigserial primary key,
  to_address text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);
create table if not exists rcs_consents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references rcs_profiles(id) on delete cascade,
  version text not null,
  scopes jsonb not null,
  given_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create index if not exists rcs_consents_profile on rcs_consents(profile_id, given_at desc);
alter table sessions add column if not exists last_seen_at timestamptz not null default now();
alter table sessions add column if not exists user_agent text;
-- A change of role, account status or password ends every session of that account.
create or replace function rcs_session_revoke() returns trigger language plpgsql as $$
begin
  if old.role is distinct from new.role or old.disabled is distinct from new.disabled or old.password_hash is distinct from new.password_hash then
    delete from sessions where user_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists rcs_session_revoke on users;
create trigger rcs_session_revoke after update on users for each row execute function rcs_session_revoke();
alter table rcs_invitations add column if not exists revoked_at timestamptz;

-- Ledger checkpoints: the head of the chain, exported for members to keep outside this database.
create table if not exists rcs_ledger_checkpoints (
  id uuid primary key default gen_random_uuid(),
  seq bigint not null,
  head_hash text not null,
  entries bigint not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Two-person rule for operator actions on accounts (role changes, disabling). The database records which
-- approved action, if any, a change belongs to; changes without one are shown as unapproved.
create table if not exists rcs_admin_actions (
  id uuid primary key default gen_random_uuid(),
  action text not null check (action in ('grant_platform_admin','revoke_platform_admin','disable_account','enable_account')),
  target_email text not null,
  reason text not null,
  proposed_by text not null,
  approved_by text,
  approved_at timestamptz,
  executed_at timestamptz,
  created_at timestamptz not null default now(),
  check (approved_by is null or approved_by <> proposed_by)
);
create or replace function rcs_admin_actions_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'rcs_admin_actions is append-only' using errcode = '23514'; end if;
  if old.action is distinct from new.action or old.target_email is distinct from new.target_email or old.reason is distinct from new.reason
     or old.proposed_by is distinct from new.proposed_by or (old.approved_by is not null and old.approved_by is distinct from new.approved_by)
     or (old.executed_at is not null and old.executed_at is distinct from new.executed_at) then
    raise exception 'rcs_admin_actions: only approval and execution may be added' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists rcs_admin_actions_guard on rcs_admin_actions;
create trigger rcs_admin_actions_guard before update or delete on rcs_admin_actions for each row execute function rcs_admin_actions_guard();
alter table rcs_privilege_log add column if not exists admin_action_id uuid;
create or replace function rcs_privilege_watch() returns trigger language plpgsql as $$
declare act uuid;
begin
  begin act := nullif(current_setting('rcs.admin_action', true), '')::uuid; exception when others then act := null; end;
  if tg_op = 'INSERT' then
    if new.role in ('platform_admin','rcs_member') then
      insert into rcs_privilege_log (user_id, old_role, new_role, old_disabled, new_disabled, admin_action_id) values (new.id, null, new.role, null, new.disabled, act);
    end if;
  elsif (old.role is distinct from new.role or old.disabled is distinct from new.disabled)
        and (old.role in ('platform_admin','rcs_member') or new.role in ('platform_admin','rcs_member')) then
    insert into rcs_privilege_log (user_id, old_role, new_role, old_disabled, new_disabled, admin_action_id) values (new.id, old.role, new.role, old.disabled, new.disabled, act);
  end if;
  return new;
end $$;

-- ===========================================================================
-- Book VII — Constitution of Collective Research and Productive Power (common institutional base)
-- Prefix cx_. Rules live in src/lib/constitution/core.ts; the database enforces what it can.
-- No table here holds a person score: identifiers name transactions, operations or institutions.
-- ===========================================================================

create table if not exists cx_institutions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,30}$'),
  name text not null,
  kind text not null check (kind in ('application','module','pool','rule_set')),
  purpose text not null,
  status text not null default 'operating' check (status in ('operating','transition','run_off','expired','replaced')),
  successor_id uuid references cx_institutions(id),
  created_at timestamptz not null default now()
);
insert into cx_institutions (code, name, kind, purpose) values
  ('CSCS-ACCESS', 'CSCS Access', 'application', 'Housing access, appeals and collective guarantee research build (Book I).'),
  ('RCS', 'Research Credit Sharing', 'module', 'Research evidence, contribution, verification and governance (Book II).'),
  ('CONSTITUTION', 'Non-Conversion Constitution', 'rule_set', 'Common institutional base: registers, mandates, capacity, thresholds, expiry (Book VII).')
on conflict (code) do nothing;

-- §9: an institution's status changes only through an expiry case, never by an administrator alone.
create or replace function cx_institution_guard() returns trigger language plpgsql as $$
declare c text;
begin
  if tg_op = 'DELETE' then raise exception 'cx_institutions: institutions expire through an expiry case, they are not deleted' using errcode = '23514'; end if;
  if new.status is distinct from old.status then
    begin c := nullif(current_setting('cx.expiry_case', true), ''); exception when others then c := null; end;
    if c is null or not exists (select 1 from cx_expiry_cases e where e.id = c::uuid and e.institution_id = new.id) then
      raise exception 'cx_institutions: status changes only through an expiry case of this institution' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create table if not exists cx_attestations (
  id uuid primary key default gen_random_uuid(),
  register text not null check (register in ('basic_provision','research_evidence','capability_operation','financial_obligation','opportunity_delivery','responsibility_control','collective_authority','renewal_dependency')),
  subject_ref text not null check (length(subject_ref) between 1 and 200),
  claim text not null,
  scope text not null,
  authority text not null,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  disposition text not null check (disposition in ('supported','contradicted','unresolved','not_observed','not_applicable')),
  evidence text,
  disposition_reason text,
  fields jsonb not null default '{}'::jsonb,
  issued_by uuid references rcs_profiles(id) on delete set null,
  data_kind text not null default 'synthetic' check (data_kind in ('synthetic','fictional','real')),
  created_at timestamptz not null default now(),
  check (disposition not in ('supported','contradicted') or coalesce(trim(evidence),'') <> ''),
  check (disposition <> 'not_applicable' or coalesce(trim(disposition_reason),'') <> ''),
  check (valid_until is null or valid_until > valid_from)
);
create index if not exists cx_attestations_register on cx_attestations(register, created_at desc);

-- §3: every attempt to use a record across registers is kept, refused ones included.
create table if not exists cx_references (
  id uuid primary key default gen_random_uuid(),
  attestation_id uuid not null references cx_attestations(id) on delete cascade,
  kind text not null,
  from_register text not null,
  to_register text not null,
  purpose text not null,
  outcome text not null check (outcome in ('issued','refused')),
  carried jsonb not null default '{}'::jsonb,
  dropped text[] not null default '{}',
  refusal_reason text,
  requested_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (outcome = 'issued' or refusal_reason is not null)
);

-- §4: bounded, time-limited mandates; provision, risk issuance, review and rule change separated.
create table if not exists cx_mandates (
  id uuid primary key default gen_random_uuid(),
  holder_id uuid not null references rcs_profiles(id) on delete cascade,
  function text not null check (function in ('provision','risk_issuance','review','rule_change')),
  scope text not null,
  institution_id uuid not null references cx_institutions(id),
  proposal_id uuid not null references rcs_proposals(id),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz,
  ended_reason text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '365 days')
);
create or replace function cx_mandate_guard() returns trigger language plpgsql as $$
begin
  if exists (select 1 from cx_mandates m where m.holder_id = new.holder_id and m.id <> new.id and m.ended_at is null
               and m.ends_at > now() and m.function <> new.function and new.ended_at is null) then
    raise exception 'cx_mandates: one member may not hold two separated functions at once' using errcode = '23514';
  end if;
  if not exists (select 1 from rcs_proposals p where p.id = new.proposal_id and p.status = 'adopted') then
    raise exception 'cx_mandates: a mandate needs an adopted collective decision' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists cx_mandate_guard on cx_mandates;
create trigger cx_mandate_guard before insert on cx_mandates for each row execute function cx_mandate_guard();

-- §3: verified capacity per resource and period; commitments never exceed it. Units never convert.
create table if not exists cx_resources (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  name text not null,
  kind text not null check (kind in ('instrument','compute','calibration','facility','dataset','production_line','financial_pool')),
  unit text not null,
  physical_ref text not null unique,
  institution_id uuid not null references cx_institutions(id),
  data_kind text not null default 'synthetic' check (data_kind in ('synthetic','fictional','real')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  -- Legally disabled: no real financial pool until legal review (docs/OPEN_ISSUES.md).
  check (kind <> 'financial_pool' or data_kind <> 'real')
);
create table if not exists cx_capacity_certificates (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references cx_resources(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  available numeric not null check (available >= 0),
  verified_by text not null,
  method text not null,
  stale_after timestamptz not null,
  recorded_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (period_end > period_start)
);
create index if not exists cx_capacity_res on cx_capacity_certificates(resource_id, period_start, created_at desc);
create table if not exists cx_commitments (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references cx_resources(id) on delete cascade,
  period_start timestamptz not null,
  amount numeric not null check (amount > 0),
  status text not null default 'committed' check (status in ('proposed','committed','released','discharged','replaced')),
  purpose text not null,
  opportunity_ref text,
  rule_version text,
  idempotency_key text not null unique,
  certificate_id uuid references cx_capacity_certificates(id),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists cx_commitments_res on cx_commitments(resource_id, period_start);

-- Productive resources: each right is held separately and granted only by a collective decision.
create table if not exists cx_resource_rights (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references cx_resources(id) on delete cascade,
  right_kind text not null check (right_kind in ('own','manage','use','stop','repair','redistribute','revise_standard')),
  holder text not null,
  scope text not null,
  proposal_id uuid references rcs_proposals(id),
  valid_until timestamptz,
  revoked_at timestamptz,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
-- §3: emergency suspension affects only the unsafe operation and keeps a route to support and challenge.
create table if not exists cx_suspensions (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references cx_resources(id) on delete cascade,
  operation text not null,
  unsafe_evidence text not null,
  surviving_route text not null,
  review_by timestamptz not null,
  lifted_at timestamptz,
  lifted_reason text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (review_by <= created_at + interval '14 days')
);

-- §4: RDT, WDT and CDT studies. A finding belongs to one study; it is never copied to another.
create table if not exists cx_threshold_studies (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('RDT','WDT','CDT')),
  title text not null,
  boundary text not null,
  subject text not null,
  task_panel text,
  horizon text not null,
  disruptions text,
  alternatives text,
  scope text not null default 'local' check (scope in ('local','wider')),
  data_kind text not null default 'constructed' check (data_kind in ('constructed','observational')),
  industry text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'CDT' or scope = 'local')
);
create table if not exists cx_threshold_findings (
  id uuid primary key default gen_random_uuid(),
  study_id uuid not null references cx_threshold_studies(id) on delete cascade,
  register text not null,
  disposition text not null check (disposition in ('supported','contradicted','unresolved','not_observed','not_applicable')),
  experiment text not null,
  evidence text,
  reason text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (disposition not in ('supported','contradicted') or coalesce(trim(evidence),'') <> ''),
  check (disposition <> 'not_applicable' or coalesce(trim(reason),'') <> '')
);
create or replace function cx_finding_register_guard() returns trigger language plpgsql as $$
declare k text;
begin
  select kind into k from cx_threshold_studies where id = new.study_id;
  if (k in ('RDT','WDT') and new.register not in ('T','E','I','D','X')) or (k = 'CDT' and new.register not in ('T','D','G','V','S','removal')) then
    raise exception 'cx_threshold_findings: register % does not belong to a % study', new.register, k using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists cx_finding_register_guard on cx_threshold_findings;
create trigger cx_finding_register_guard before insert on cx_threshold_findings for each row execute function cx_finding_register_guard();

-- §7: time accounts. Private to the member; never linked to any entitlement.
create table if not exists cx_time_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references rcs_profiles(id) on delete cascade,
  account text not null,
  phase text not null check (phase in ('before','after')),
  category text not null check (category in ('execution','oversight','maintenance','waiting','training','replication','care','discretionary')),
  bearer text not null check (bearer in ('self','paid_staff','unpaid_participant','upstream_supplier','automated')),
  hours numeric not null check (hours >= 0 and hours <= 10000),
  support_adequate boolean,
  output_required boolean,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists cx_time_owner on cx_time_entries(owner_id, account);

-- §9: expiry, transformation and replacement of an institution.
create table if not exists cx_expiry_cases (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references cx_institutions(id),
  kind text not null check (kind in ('retire','transform','replace')),
  successor_id uuid references cx_institutions(id),
  successor_description text,
  reason text not null,
  criteria jsonb not null default '{}'::jsonb,
  proposal_id uuid references rcs_proposals(id),
  status text not null default 'proposed' check (status in ('proposed','transition','run_off','completed','rejected','withdrawn')),
  objection_until timestamptz not null,
  obligations_declared boolean not null default false,
  runoff_funding text,
  runoff_until timestamptz,
  history jsonb not null default '[]'::jsonb,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (objection_until >= created_at + interval '14 days'),
  check (kind <> 'replace' or successor_id is not null or coalesce(trim(successor_description),'') <> '')
);
create unique index if not exists cx_expiry_one_open on cx_expiry_cases(institution_id) where status in ('proposed','transition','run_off');
drop trigger if exists cx_institution_guard on cx_institutions;
create trigger cx_institution_guard before update or delete on cx_institutions for each row execute function cx_institution_guard();

create table if not exists cx_obligations (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cx_expiry_cases(id) on delete cascade,
  kind text not null check (kind in ('guarantee','reservation','appeal','record_custody','service','research_claim','other')),
  description text not null,
  holder text not null,
  status text not null default 'outstanding' check (status in ('outstanding','discharged','replaced_equivalent','resolved_by_process')),
  holder_accepted boolean,
  resolution text,
  updated_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'outstanding' or coalesce(trim(resolution),'') <> '')
);
create table if not exists cx_expiry_objections (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cx_expiry_cases(id) on delete cascade,
  author_id uuid references rcs_profiles(id) on delete set null,
  grounds text not null,
  status text not null default 'open' check (status in ('open','upheld','dismissed')),
  resolved_by uuid references rcs_profiles(id) on delete set null,
  resolution text,
  created_at timestamptz not null default now(),
  check (status = 'open' or (resolved_by is not null and coalesce(trim(resolution),'') <> '')),
  check (resolved_by is null or resolved_by is distinct from author_id)
);
create table if not exists cx_retention_plans (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cx_expiry_cases(id) on delete cascade,
  record_class text not null,
  permission_basis text not null,
  custodian text not null,
  retain_until timestamptz not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists cx_recourse_tests (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cx_expiry_cases(id) on delete cascade,
  phase text not null check (phase in ('before','during','after')),
  channel text not null,
  worked boolean not null,
  note text not null,
  tested_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- §8: falsification gates, one report per gate. No combined score.
create table if not exists cx_gate_reports (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references cx_institutions(id),
  gate text not null check (gate in ('reach_existence','science','delivery','material_renewal','refusal_restoration','authority','capital_dependence','method_expiry')),
  status text not null check (status in ('met','not_met','unresolved','not_observed')),
  finding text not null,
  uncertainty text not null,
  helped int check (helped >= 0),
  harmed int check (harmed >= 0),
  displaced int check (displaced >= 0),
  evidence text,
  data_kind text not null default 'synthetic' check (data_kind in ('synthetic','fictional','real')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status <> 'met' or coalesce(trim(evidence),'') <> '')
);

do $$ begin
  alter table rcs_ledger drop constraint if exists rcs_ledger_record_type_check;
  alter table rcs_ledger add constraint rcs_ledger_record_type_check check (record_type in
    ('evidence','version','verification','vote','proposal','rule_version','attribution','relation_claim','audit_item','pledge','rdt_observation','participation',
     'cx_attestation','cx_reference','cx_threshold_finding','cx_expiry_case','cx_gate_report','cx_commitment')) not valid;
end $$;

-- §4: the personal RDT log gains the two registers it lacked (I: operative institutional authority, D: durability).
do $$ begin
  alter table rcs_rdt_observations drop constraint if exists rcs_rdt_observations_axis_check;
  alter table rcs_rdt_observations add constraint rcs_rdt_observations_axis_check check (axis in
    ('technical_substitutability','economic_incentive','institutional_authority','durability','actual_exclusion'));
end $$;

-- ===================================================================================================
-- Book V — Research Operational-Shape Redistribution System (RSRS), Phase 4.
-- Operations are allocated to bundles of material components. No table here holds a person-level
-- score or ranking; refusal and exit leave no adverse mark; allocation never starts a bodily
-- intervention, an augmentation or instrument control without an adopted approval.
-- ===================================================================================================
insert into cx_institutions (code, name, kind, purpose) values
  ('RSRS', 'Research Operational-Shape Redistribution System', 'module', 'Research allocation and capability formation across heterogeneous bodies (Book V).')
on conflict (code) do nothing;

create table if not exists rs_problems (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  title text not null,
  question text not null,
  budget numeric not null check (budget >= 0),
  interval_start timestamptz not null,
  interval_end timestamptz not null,
  authority text not null,
  authority_id uuid references rcs_profiles(id) on delete set null,
  policy text not null default 'integration_first' check (policy in ('cost_first','integration_first','replication_first','identifier')),
  contract_code text,
  status text not null default 'active' check (status in ('active','reviewing','closed','suspended')),
  data_kind text not null default 'synthetic' check (data_kind in ('synthetic','fictional','real')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (interval_end > interval_start)
);

create table if not exists rs_operations (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references rs_problems(id) on delete cascade,
  code text not null check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  title text not null,
  patterns text[] not null check (cardinality(patterns) > 0 and patterns <@ array['repetition','optimisation','discrimination','composition','invention','method_revision','criterion_revision','augmentation','governance']),
  input_contract text not null,
  output_contract text not null,
  failure_conditions text not null,
  caps text[] not null check (cardinality(caps) > 0),
  duration int not null check (duration between 1 and 1000),
  depends_on uuid[] not null default '{}',
  replicates_id uuid references rs_operations(id),
  hazard text not null default 'none' check (hazard in ('none','instrument_control','body_intervention')),
  exploratory boolean not null default false,
  status text not null default 'proposed' check (status in ('proposed','validated','allocated','running','checking','completed','cancelled','retired')),
  evidence text,
  evidence_valid_until timestamptz,
  residual_functions text,
  closing_reason text,
  data_kind text not null default 'synthetic' check (data_kind in ('synthetic','fictional','real')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (problem_id, code),
  -- Legally and ethically disabled: no real bodily intervention is registered at all (§9).
  check (hazard <> 'body_intervention' or data_kind <> 'real'),
  check (status <> 'retired' or coalesce(trim(residual_functions),'') <> '')
);

create table if not exists rs_bearers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  name text not null,
  kind text not null check (kind in ('human','ai','robot','instrument','sensor','compute','calibration','composite')),
  owner text not null,
  failure_domains text[] not null default '{}',
  capacity numeric not null check (capacity > 0),
  cost_per_unit numeric not null check (cost_per_unit >= 0),
  profile_id uuid references rcs_profiles(id) on delete cascade,
  resource_id uuid references cx_resources(id),
  data_kind text not null default 'synthetic' check (data_kind in ('synthetic','fictional','real')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  -- A human bearer is always a member registering themself; nobody registers another person.
  check ((kind = 'human') = (profile_id is not null)),
  check (kind <> 'human' or created_by = profile_id)
);

create table if not exists rs_capabilities (
  id uuid primary key default gen_random_uuid(),
  bearer_id uuid not null references rs_bearers(id) on delete cascade,
  cap text not null,
  claim_kind text not null default 'ordinary' check (claim_kind in ('ordinary','augmentation')),
  description text not null,
  status text not null default 'proposed' check (status in ('proposed','testing','verified','not_established','expired')),
  valid_until timestamptz,
  claimed_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);
create table if not exists rs_capability_tests (
  id uuid primary key default gen_random_uuid(),
  capability_id uuid not null references rs_capabilities(id) on delete cascade,
  kind text not null check (kind in ('performance','calibration','retention','transfer')),
  outcome text not null check (outcome in ('pass','fail')),
  evidence text not null,
  tested_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- §9: "verified" needs an independent passing test of every required kind (augmentation: performance,
-- retention and transfer). The rule is also in the code; the database refuses a shortcut.
create or replace function rs_capability_guard() returns trigger language plpgsql as $$
declare k text; req text[]; human uuid;
begin
  if new.status = 'verified' then
    req := case when new.claim_kind = 'augmentation' then array['performance','retention','transfer'] else array['performance'] end;
    select profile_id into human from rs_bearers where id = new.bearer_id;
    foreach k in array req loop
      if not exists (select 1 from rs_capability_tests t where t.capability_id = new.id and t.kind = k and t.outcome = 'pass'
                      and t.tested_by is distinct from new.claimed_by and t.tested_by is distinct from human) then
        raise exception 'rs_capability_unverified: % needs an independent passing % test', new.cap, k;
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists rs_capability_guard on rs_capabilities;
create trigger rs_capability_guard before insert or update on rs_capabilities for each row execute function rs_capability_guard();

create table if not exists rs_participation (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references rs_problems(id) on delete cascade,
  bearer_id uuid not null references rs_bearers(id) on delete cascade,
  state text not null default 'active' check (state in ('active','refused','exited','appeal_pending','eligible')),
  updated_at timestamptz not null default now(),
  unique (problem_id, bearer_id)
);
create table if not exists rs_participation_events (
  id uuid primary key default gen_random_uuid(),
  participation_id uuid not null references rs_participation(id) on delete cascade,
  from_state text,
  to_state text not null,
  action text not null,
  reason text not null,
  actor_id uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists rs_rounds (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references rs_problems(id) on delete cascade,
  policy text not null,
  contract_id uuid,
  result jsonb not null,
  comparison jsonb not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists rs_assignments (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references rs_rounds(id) on delete cascade,
  operation_id uuid not null references rs_operations(id) on delete cascade,
  bearer_ids uuid[] not null check (cardinality(bearer_ids) > 0),
  domains text[] not null default '{}',
  cost numeric not null check (cost >= 0),
  human_time numeric not null check (human_time >= 0),
  needs_approval boolean not null,
  status text not null default 'proposed' check (status in ('proposed','reserved','running','checking','completed','failed','withdrawn','cancelled')),
  approval_proposal_id uuid references rcs_proposals(id),
  commitment_ids uuid[] not null default '{}',
  started_by uuid references rcs_profiles(id) on delete set null,
  verified_by uuid references rcs_profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rs_assignments_op on rs_assignments(operation_id);
create table if not exists rs_consents (
  assignment_id uuid not null references rs_assignments(id) on delete cascade,
  bearer_id uuid not null references rs_bearers(id) on delete cascade,
  decision text not null check (decision in ('consent','refuse')),
  created_at timestamptz not null default now(),
  primary key (assignment_id, bearer_id)
);

-- §9, §13: no proposal or allocation starts an augmentation, a bodily intervention or instrument control
-- by itself. Starting one needs an adopted collective approval, checked here as well as in code.
create or replace function rs_assignment_guard() returns trigger language plpgsql as $$
begin
  if new.status in ('running','checking','completed') and new.needs_approval then
    if new.approval_proposal_id is null or not exists (select 1 from rcs_proposals p where p.id = new.approval_proposal_id and p.status = 'adopted') then
      raise exception 'rs_approval_required: this operation needs an adopted approval before it starts';
    end if;
  end if;
  if new.status = 'completed' and (new.verified_by is null or new.verified_by = new.started_by
      or exists (select 1 from rs_bearers b where b.id = any(new.bearer_ids) and b.profile_id = new.verified_by)) then
    raise exception 'rs_verification_not_independent';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists rs_assignment_guard on rs_assignments;
create trigger rs_assignment_guard before insert or update on rs_assignments for each row execute function rs_assignment_guard();

create table if not exists rs_events (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid references rs_problems(id) on delete set null,
  kind text not null check (kind in ('substitution','exclusion','retention','new_generation','inheritance','standard_revision','effective_access')),
  fields jsonb not null default '{}',
  evidence text not null check (trim(evidence) <> ''),
  data_kind text not null default 'synthetic' check (data_kind in ('synthetic','fictional','real')),
  recorded_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists rs_reviews (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references rs_problems(id) on delete cascade,
  justified text not null check (justified in ('yes','partly','no')),
  reasons text not null,
  unmet int not null check (unmet >= 0),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists rs_contracts (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  version int not null check (version >= 1),
  policy text not null check (policy in ('cost_first','integration_first','replication_first','identifier')),
  criteria text not null,
  evidence text not null,
  affected text not null,
  resource_consequences text not null,
  status text not null default 'trial' check (status in ('proposed','trial','adopted','rejected','superseded')),
  trial_until timestamptz not null,
  cross_version jsonb,
  probe jsonb,
  floors text[] not null default '{}',
  lost_capacities text,
  proposal_id uuid references rcs_proposals(id),
  closing_reason text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (code, version),
  check (status <> 'adopted' or proposal_id is not null)
);
create unique index if not exists rs_contracts_one_adopted on rs_contracts(code) where status = 'adopted';

do $$ begin
  alter table rcs_ledger drop constraint if exists rcs_ledger_record_type_check;
  alter table rcs_ledger add constraint rcs_ledger_record_type_check check (record_type in
    ('evidence','version','verification','vote','proposal','rule_version','attribution','relation_claim','audit_item','pledge','rdt_observation','participation',
     'cx_attestation','cx_reference','cx_threshold_finding','cx_expiry_case','cx_gate_report','cx_commitment',
     'rs_operation','rs_capability_test','rs_assignment','rs_event','rs_contract','rs_round')) not valid;
end $$;

-- ===================================================================================================
-- Book III: The Political Economy of Autonomous Production (Phase 5).
-- Industries are constructed or fictional fixtures: no real labour relation is recorded before legal
-- review. Nothing here stores an individual worker, and nothing decides employment or excludes anyone.
-- WDT runs are constructed diagnostics; P and WDE are recorded apart from evidence, never computed.
-- Each action on a line needs its own right from cx_resource_rights; ownership implies none of them.
-- ===================================================================================================
insert into cx_institutions (code, name, kind, purpose) values
  ('PRODUCTION', 'Autonomous Production Audit', 'module', 'Industrial dependence, WDT diagnostics, rights over lines and time accounts (Book III).')
on conflict (code) do nothing;

create table if not exists pr_industries (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  scenario text check (scenario in ('A','B','C','D','E','F','G','H','I','J','K','L')),
  name text not null,
  assets text not null,
  labour_dependence text not null,
  capital_dependence text not null,
  automation text not null,
  maintenance text not null,
  energy text not null,
  resources text not null,
  energy_limit numeric not null check (energy_limit >= 0),
  resource_limit numeric not null check (resource_limit >= 0),
  critical_dependency text not null,
  intervention text not null,
  defeat_test text not null,
  resource_id uuid references cx_resources(id) on delete set null,
  -- Legally disabled: 'real' (an actual workplace) is not accepted before legal review.
  data_kind text not null default 'constructed' check (data_kind in ('constructed','fictional')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists pr_wdt_runs (
  id uuid primary key default gen_random_uuid(),
  industry_id uuid not null references pr_industries(id) on delete cascade,
  params jsonb not null,
  result jsonb not null,
  d_f numeric check (d_f between 0 and 1),
  d_g numeric check (d_g between 0 and 1),
  threshold_study_id uuid references cx_threshold_studies(id) on delete set null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists pr_wdt_runs_ind on pr_wdt_runs(industry_id, created_at desc);

-- §4.1 evidence registers, §2.6 capital predicates, §9.4 relation ledger, §9.5 class formation, WDT P/WDE.
create table if not exists pr_observations (
  id uuid primary key default gen_random_uuid(),
  industry_id uuid not null references pr_industries(id) on delete cascade,
  family text not null,
  register text not null,
  disposition text not null check (disposition in ('warranted','contradicted','unresolved')),
  evidence text,
  interval_label text not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (disposition = 'unresolved' or coalesce(trim(evidence),'') <> ''),
  check (
    (family = 'evidence' and register in ('work_organisation','capture','productive_integration','contribution','terms_rights','substitution','relation_change','collective_power')) or
    (family = 'capital' and register in ('wage_purchase','living_labour','commodity_mediation','monetary_self_expansion','property_exclusion','control_of_renewal')) or
    (family = 'relation' and register in ('asset_access','wage_dependence','output_claims','interrupt_revise','renewal_responsibility')) or
    (family = 'formation' and register in ('S','A','M','E','R')) or
    (family = 'wdt_apart' and register in ('P','WDE')))
);
create index if not exists pr_observations_ind on pr_observations(industry_id, family, register, created_at);

-- §9.3: an action on a line names the right it exercises. A stop keeps a surviving route.
create table if not exists pr_line_actions (
  id uuid primary key default gen_random_uuid(),
  industry_id uuid not null references pr_industries(id) on delete cascade,
  action text not null check (action in ('use','stop','resume','repair','redistribute','revise_standard')),
  right_id uuid not null references cx_resource_rights(id),
  holder text not null,
  justification text not null check (trim(justification) <> ''),
  surviving_route text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (action <> 'stop' or coalesce(trim(surviving_route),'') <> '')
);

-- Time saved by automation versus free time actually returned. Cohort aggregates only (at least 5 bodies).
create table if not exists pr_time_accounts (
  id uuid primary key default gen_random_uuid(),
  industry_id uuid not null references pr_industries(id) on delete cascade,
  cohort text not null,
  cohort_size int not null check (cohort_size >= 5),
  period_label text not null,
  saved_hours numeric not null check (saved_hours >= 0),
  returned_hours numeric not null check (returned_hours >= 0),
  reassigned_hours numeric not null default 0 check (reassigned_hours >= 0),
  unpaid_shift_hours numeric not null default 0 check (unpaid_shift_hours >= 0),
  recaptured_hours numeric not null default 0 check (recaptured_hours >= 0),
  income_maintained boolean,
  evidence text not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

do $$ begin
  alter table rcs_ledger drop constraint if exists rcs_ledger_record_type_check;
  alter table rcs_ledger add constraint rcs_ledger_record_type_check check (record_type in
    ('evidence','version','verification','vote','proposal','rule_version','attribution','relation_claim','audit_item','pledge','rdt_observation','participation',
     'cx_attestation','cx_reference','cx_threshold_finding','cx_expiry_case','cx_gate_report','cx_commitment',
     'rs_operation','rs_capability_test','rs_assignment','rs_event','rs_contract','rs_round',
     'pr_wdt_run','pr_observation','pr_line_action','pr_time_account')) not valid;
end $$;

-- ===================================================================================================
-- Recourse After Approval (Phase 6). Approval, a timely decision, an offered unit, a signed contract,
-- possession and continued residence are separate states; none is inferred from another. Guarantees are
-- reserved capacity (B − E ≥ cap), not payments; a sponsor exit stops new commitments and keeps old ones.
-- Guarantors stay synthetic-only (no real guarantee before legal review).
-- ===================================================================================================
create table if not exists case_access_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cases(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  stage text not null check (stage in ('reached','approved_conditional','approved','timely','unit_offered','contract_signed','moved_in',
                                       'retained_30','retained_90','exited_agreed','access_lost','support_lapsed','support_restored')),
  occurred_on date not null,
  evidence text,
  note text,
  recorded_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (stage not in ('contract_signed','moved_in','retained_30','retained_90','exited_agreed','access_lost') or coalesce(trim(evidence),'') <> '')
);
create index if not exists case_access_case on case_access_events(case_id, occurred_on, created_at);
create unique index if not exists case_access_once on case_access_events(case_id, stage) where stage not in ('support_lapsed','support_restored');

-- The staffed control route: same contracts and powers, handled without the platform (§7, §11).
alter table cases add column if not exists route text not null default 'platform';
do $$ begin
  alter table cases add constraint cases_route_check check (route in ('platform','staffed'));
exception when duplicate_object then null; end $$;

-- Liquid backing of a (synthetic) guarantor; claims draw it down. Sponsor exit: no new commitments.
create table if not exists guarantor_funding (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  guarantor_id uuid not null references guarantors(id) on delete cascade,
  kind text not null check (kind in ('opening','top_up')),
  amount_yen bigint not null check (amount_yen > 0),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table guarantors add column if not exists exited_at timestamptz;
alter table guarantors add column if not exists exit_reason text;
alter table guarantee_allocations add column if not exists claimed_at timestamptz;
alter table guarantee_allocations add column if not exists released_at timestamptz;

-- Denials are reported separately from approvals and from people never reaching allocation.
create table if not exists guarantee_denials (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  guarantor_id uuid not null references guarantors(id) on delete cascade,
  case_id uuid references cases(id) on delete set null,
  reason text not null check (reason in ('headroom','sponsor_exit')),
  amount_yen bigint not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Earlier copies of rcs_ledger_record_type_check are added 'not valid' so that re-running this file on a
-- database that already holds later record types succeeds; the last, complete list below validates all rows.
-- ===================================================================================================
-- Book IV: Pre-Offence Operational Shapes (Phase 7).
-- A case concerns a specified operation and an independently justified endpoint, never a person. There is
-- no column for a name, a risk score, a danger label or a prediction. A restriction limits one operation of
-- one pseudonymous channel, needs evidence, authority, an alternative route and a review within 14 days,
-- and can never touch basic support, challenge, political participation or protected services. Historical
-- findings, the present restriction, restoration and obligations are separate registers (§7.4).
-- Cases stay constructed or fictional: no real incident is recorded before legal and safeguarding review.
-- ===================================================================================================
insert into cx_institutions (code, name, kind, purpose) values
  ('PROTECTION', 'Protective Operations Audit', 'module', 'Scoped protective restrictions, MSOI evidence addresses and the nine functional candidates (Book IV).')
on conflict (code) do nothing;

create table if not exists po_cases (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  operation text not null check (trim(operation) <> ''),
  endpoint text not null check (trim(endpoint) <> ''),
  boundary text not null check (trim(boundary) <> ''),
  horizon text not null check (trim(horizon) <> ''),
  rule_version text not null check (trim(rule_version) <> ''),
  -- Legally disabled: 'real' incidents are not accepted before legal and safeguarding review.
  data_kind text not null default 'constructed' check (data_kind in ('constructed','fictional')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- §4.2, §5, §5.1, §5.2: one evidence address per record; clocks apart; missing is not negative.
create table if not exists po_evidence (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references po_cases(id) on delete cascade,
  ms text not null check (ms in ('MS0','MS1','MS2','MS3','MS4','MS5','MS6','MS7','MS8','MS9','MS10')),
  time_window text not null check (time_window in ('T0','T1','T2','T3','T4','T5','T6')),
  bridge text not null check (bridge in ('constitution','transmission','causal','observation','qualification','execution')),
  status text not null check (status in ('supported','contradicted','unresolved','not_observed','not_applicable')),
  claim text not null check (trim(claim) <> ''),
  source text,
  address_domain text,
  s_scale text, s_size text, s_speed text, s_structure text, s_sensitivity text,
  occurred_at timestamptz, acquired_at timestamptz, verified_at timestamptz,
  losses text[] not null default '{}' check (losses <@ array['acquisition','representational','temporal','resolution','relational','access_restriction','replay_deficit']),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status not in ('supported','contradicted') or coalesce(trim(source),'') <> '')
);
create index if not exists po_evidence_case on po_evidence(case_id, created_at);

-- §6: a functional description of this case's operation (append-only; the latest per candidate stands).
create table if not exists po_candidates (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references po_cases(id) on delete cascade,
  candidate text not null check (candidate in ('A','U','I','D','C','V','L','R','F')),
  state text not null check (state in ('present','absent','unresolved')),
  evidence_id uuid references po_evidence(id) on delete set null,
  note text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (state = 'unresolved' or evidence_id is not null)
);

-- §7.1: plural responsibility profile. Bearers are offices or roles; nothing is summed.
create table if not exists po_profile (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references po_cases(id) on delete cascade,
  dimension text not null check (dimension in ('G','P','C','W','K','N','L','B','R')),
  bearer text not null check (trim(bearer) <> ''),
  status text not null check (status in ('supported','contradicted','unresolved','not_applicable')),
  evidence text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status not in ('supported','contradicted') or coalesce(trim(evidence),'') <> '')
);

-- §7.4, §9.1, §9.4: the present protective clock. One operation, one channel; never basic support.
create table if not exists po_restrictions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references po_cases(id) on delete cascade,
  channel text not null check (channel ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  scope text not null check (scope in ('reserve_administration','evidence_administration','elevated_transaction','guarantee_issue','fund_transfer','contact_with_party')),
  ground text not null check (ground in ('contract_breach','immediate_safety','conflict_of_interest','legal_restriction')),
  evidence text not null check (trim(evidence) <> ''),
  authority text not null check (trim(authority) <> ''),
  decided_office text,
  concerns_office text,
  alternative_route text not null check (trim(alternative_route) <> ''),
  victim_safety text,
  decided_on date not null default current_date,
  review_due date not null,
  lifted_at timestamptz,
  decided_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (review_due >= decided_on and review_due <= decided_on + 14)
);
create index if not exists po_restrictions_case on po_restrictions(case_id);

-- Refused attempts are kept (prohibited ground, unrestrictable scope, conflicted decider).
create table if not exists po_refusals (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references po_cases(id) on delete cascade,
  attempted_scope text not null,
  attempted_ground text not null,
  codes text[] not null,
  attempted_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists po_reviews (
  id uuid primary key default gen_random_uuid(),
  restriction_id uuid not null references po_restrictions(id) on delete cascade,
  outcome text not null check (outcome in ('lift','retain','unknown')),
  reviewer_office text,
  reason text,
  next_review_due date,
  reviewed_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (outcome <> 'retain' or next_review_due is not null),
  check (outcome = 'unknown' or coalesce(trim(reason),'') <> '')
);

-- Historical clock H(q): append-only; a correction is a new record, the old one stays.
create table if not exists po_findings (
  id uuid primary key default gen_random_uuid(),
  restriction_id uuid not null references po_restrictions(id) on delete cascade,
  status text not null check (status in ('supported','contradicted','unresolved')),
  evidence text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status = 'unresolved' or coalesce(trim(evidence),'') <> '')
);

-- Restoration clock D(q,t) / S(q,t): an original delivery and a substitute are different records.
create table if not exists po_deliveries (
  id uuid primary key default gen_random_uuid(),
  restriction_id uuid not null references po_restrictions(id) on delete cascade,
  kind text not null check (kind in ('original','substitute')),
  adequacy text not null check (adequacy in ('adequate','inadequate','unresolved')),
  evidence text not null check (trim(evidence) <> ''),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Fourth clock: an obligation survives a change of role; it is discharged only by fulfilment evidence.
create table if not exists po_obligations (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references po_cases(id) on delete cascade,
  bearer text not null check (trim(bearer) <> ''),
  description text not null check (trim(description) <> ''),
  due_on date not null,
  fulfilled_on date,
  fulfilment_evidence text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (fulfilled_on is null or coalesce(trim(fulfilment_evidence),'') <> '')
);

do $$ begin
  alter table rcs_ledger drop constraint if exists rcs_ledger_record_type_check;
  alter table rcs_ledger add constraint rcs_ledger_record_type_check check (record_type in
    ('evidence','version','verification','vote','proposal','rule_version','attribution','relation_claim','audit_item','pledge','rdt_observation','participation',
     'cx_attestation','cx_reference','cx_threshold_finding','cx_expiry_case','cx_gate_report','cx_commitment',
     'rs_operation','rs_capability_test','rs_assignment','rs_event','rs_contract','rs_round',
     'pr_wdt_run','pr_observation','pr_line_action','pr_time_account',
     'po_evidence','po_restriction','po_review','po_finding','po_delivery','po_obligation')) not valid;
end $$;

-- ===================================================================================================
-- Book VI: The Invariance of Capitalist Operational Shapes in the Quantum Age (Phase 8).
-- An investigation addresses a service and a technology contrast across MS0–MS10 with the twenty-feature
-- register C01–C20. Features are supported / contradicted / unresolved per claim; nothing is summed into a
-- score of a person, an institution or a capital. No quantum processor is used by this build: an
-- investigation's quantum execution can only be 'none' or 'classical_simulation'. A hardware run is not
-- accepted until one is actually performed and independently evidenced.
-- ===================================================================================================
insert into cx_institutions (code, name, kind, purpose) values
  ('ATLAS', 'Operational-Shape Atlas', 'module', 'MS0–MS10 extraction atlas and the twenty-feature register (Book VI).')
on conflict (code) do nothing;

create table if not exists qa_investigations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  target_service text not null check (trim(target_service) <> ''),
  technology_contrast text not null check (trim(technology_contrast) <> ''),
  task text not null check (trim(task) <> ''),
  interval_label text not null check (trim(interval_label) <> ''),
  boundary text not null check (trim(boundary) <> ''),
  quantum_execution text not null default 'none' check (quantum_execution in ('none','classical_simulation')),
  data_kind text not null default 'constructed' check (data_kind in ('constructed','fictional')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- §3, §5: one claim about one feature. Retention and expiration have their own evidential requirements.
create table if not exists qa_claims (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references qa_investigations(id) on delete cascade,
  feature text not null check (feature ~ '^C(0[1-9]|1[0-9]|20)$'),
  kind text not null check (kind in ('presence','retention','expiration')),
  status text not null check (status in ('supported','contradicted','unresolved')),
  ms text check (ms in ('MS0','MS1','MS2','MS3','MS4','MS5','MS6','MS7','MS8','MS9','MS10')),
  evidence text,
  baseline text, perturbation text, renewed_observation text,
  previous_positive text, withdrawal text,
  rivals_excluded text[] not null default '{}' check (rivals_excluded <@ array['invisibility','inactivity','displacement']),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status = 'unresolved' or (coalesce(trim(evidence),'') <> '' and ms is not null)),
  check (kind <> 'retention' or status <> 'supported' or (coalesce(trim(baseline),'') <> '' and coalesce(trim(perturbation),'') <> '' and coalesce(trim(renewed_observation),'') <> '')),
  check (kind <> 'expiration' or status <> 'supported' or (coalesce(trim(previous_positive),'') <> '' and coalesce(trim(withdrawal),'') <> ''
         and rivals_excluded @> array['invisibility','inactivity','displacement']))
);
create index if not exists qa_claims_inv on qa_claims(investigation_id, feature, created_at);

-- Appendix B: a dependency record per address. Inaccessible addresses are marked, never filled in.
create table if not exists qa_dependencies (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references qa_investigations(id) on delete cascade,
  ms text not null check (ms in ('MS0','MS1','MS2','MS3','MS4','MS5','MS6','MS7','MS8','MS9','MS10')),
  description text not null check (trim(description) <> ''),
  accessible boolean not null default true,
  contractual boolean,
  physical_necessity boolean,
  replaceable text not null default 'unresolved' check (replaceable in ('yes','no','unresolved')),
  shared_root boolean not null default false,
  valid_until text,
  evidence_quality text not null default 'unresolved' check (evidence_quality in ('direct','indirect','stipulated','unresolved')),
  evidence text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (accessible or (contractual is null and physical_necessity is null and replaceable = 'unresolved'))
);

do $$ begin
  alter table rcs_ledger drop constraint if exists rcs_ledger_record_type_check;
  alter table rcs_ledger add constraint rcs_ledger_record_type_check check (record_type in
    ('evidence','version','verification','vote','proposal','rule_version','attribution','relation_claim','audit_item','pledge','rdt_observation','participation',
     'cx_attestation','cx_reference','cx_threshold_finding','cx_expiry_case','cx_gate_report','cx_commitment',
     'rs_operation','rs_capability_test','rs_assignment','rs_event','rs_contract','rs_round',
     'pr_wdt_run','pr_observation','pr_line_action','pr_time_account',
     'po_evidence','po_restriction','po_review','po_finding','po_delivery','po_obligation',
     'qa_investigation','qa_claim','qa_dependency')) not valid;
end $$;

-- ===================================================================================================
-- Phase 9: integrated institutional comparison (spec §10). A stored run keeps the parameters, seeds and
-- the result's hash so anyone can replay it; results are synthetic and say nothing about real effects.
-- ===================================================================================================
create table if not exists ix_runs (
  id uuid primary key default gen_random_uuid(),
  model_version text not null,
  label text not null,
  params jsonb not null,
  seeds int[] not null check (cardinality(seeds) between 2 and 32),
  result_hash text not null,
  results jsonb not null,
  synthetic boolean not null default true check (synthetic),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

do $$ begin
  alter table rcs_ledger drop constraint if exists rcs_ledger_record_type_check;
  alter table rcs_ledger add constraint rcs_ledger_record_type_check check (record_type in
    ('evidence','version','verification','vote','proposal','rule_version','attribution','relation_claim','audit_item','pledge','rdt_observation','participation',
     'cx_attestation','cx_reference','cx_threshold_finding','cx_expiry_case','cx_gate_report','cx_commitment',
     'rs_operation','rs_capability_test','rs_assignment','rs_event','rs_contract','rs_round',
     'pr_wdt_run','pr_observation','pr_line_action','pr_time_account',
     'po_evidence','po_restriction','po_review','po_finding','po_delivery','po_obligation',
     'qa_investigation','qa_claim','qa_dependency','ix_run'));
end $$;

-- ===================================================================================================
-- Final audit: MHEG brought into line with Book I Schedule C. Separate records for the screening decision
-- and any consequential decision of the fund; the high-impact determination with reasons; per guarantee the
-- criterion, responsible actor, evidence, challenge to it, finding and next review date; three findings
-- (established, contradicted, unestablished); every finding kept, so a later repair cannot erase an earlier
-- loss; and three dated closing answers (the person, the rule, the next similarly situated person).
-- ===================================================================================================
alter table mheg_assessments add column if not exists decision_kind text not null default 'screening' check (decision_kind in ('screening','fund_consequential'));
alter table mheg_assessments add column if not exists treatment text;
alter table mheg_assessments add column if not exists decision_date date;
alter table mheg_assessments add column if not exists opportunity text;
alter table mheg_assessments add column if not exists jurisdiction text;
alter table mheg_assessments add column if not exists authority text;
alter table mheg_assessments add column if not exists high_impact boolean;
alter table mheg_assessments add column if not exists high_impact_reason text;
alter table mheg_assessments add column if not exists access_answer text;
alter table mheg_assessments add column if not exists access_answered_on date;
alter table mheg_assessments add column if not exists rule_answer text;
alter table mheg_assessments add column if not exists rule_answered_on date;
alter table mheg_assessments add column if not exists next_answer text;
alter table mheg_assessments add column if not exists next_answered_on date;
alter table mheg_items add column if not exists criterion text;
alter table mheg_items add column if not exists responsible text;
alter table mheg_items add column if not exists evidence text;
alter table mheg_items add column if not exists evidence_challenge text;
alter table mheg_items add column if not exists next_review date;
do $$ begin
  alter table mheg_items drop constraint if exists mheg_items_status_check;
  update mheg_items set status = case status when 'met' then 'established' when 'not_met' then 'contradicted' else 'unestablished' end
   where status not in ('established','contradicted','unestablished');
  alter table mheg_items alter column status set default 'unestablished';
  alter table mheg_items add constraint mheg_items_status_check check (status in ('established','contradicted','unestablished'));
end $$;
create table if not exists mheg_findings (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references mheg_assessments(id) on delete cascade,
  org_id uuid not null references organizations(id) on delete cascade,
  condition_no int not null check (condition_no between 1 and 12),
  basis text not null check (basis in ('current_law','contract','proposed_norm')),
  status text not null check (status in ('established','contradicted','unestablished')),
  criterion text, responsible text, evidence text, evidence_challenge text, next_review date, note text,
  recorded_by uuid references users(id) on delete set null,
  recorded_at timestamptz not null default now()
);
alter table cx_commitments add column if not exists channel text check (channel ~ '^[a-z0-9][a-z0-9-]{1,40}$');
-- Daily salt for hashed client keys in rcs_rate_limits; rows older than two days are deleted.
create table if not exists rcs_rate_salts (
  day date primary key,
  salt text not null default gen_random_uuid()::text
);
-- Counters keyed by a raw address (before the final audit) are removed.
delete from rcs_rate_limits where key ~ '^signup:' and key !~ '^signup:c:';
create index if not exists mheg_findings_item on mheg_findings(assessment_id, condition_no, recorded_at);

-- Phase 10 §6: mail. Every message goes through rcs_outbox; delivery (SMTP or by hand) is separate.
alter table rcs_outbox add column if not exists kind text not null default 'verify_email'
  check (kind in ('verify_email','password_reset','member_invite','security_notice'));
alter table rcs_outbox add column if not exists attempts int not null default 0;
alter table rcs_outbox add column if not exists last_error text;
alter table rcs_outbox add column if not exists sent_via text;
do $$ begin
  alter table rcs_email_tokens drop constraint if exists rcs_email_tokens_purpose_check;
  alter table rcs_email_tokens add constraint rcs_email_tokens_purpose_check check (purpose in ('verify_email','password_reset','member_invite'));
end $$;
-- Browsers an account has signed in from (hashed with the account id); a new one triggers a notice.
create table if not exists known_devices (
  user_id uuid not null references users(id) on delete cascade,
  device_hash text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, device_hash)
);

-- Phase 10 §5: backups must not bring erased people back. Every deleted account and housing case leaves a
-- hash of its id here (never the id or any content); restoring an older backup re-applies these
-- erasures (scripts/backup.mts restore), and backups are kept only for BACKUP_RETENTION_DAYS.
create table if not exists erasure_log (
  subject_type text not null check (subject_type in ('user','case')),
  subject_hash text not null,
  erased_at timestamptz not null default now(),
  primary key (subject_type, subject_hash)
);
create or replace function cscs_erasure_hash(kind text, id uuid) returns text language sql immutable as $$
  select encode(sha256(convert_to('erasure:' || kind || ':' || id::text, 'UTF8')), 'hex')
$$;
create or replace function cscs_log_erasure() returns trigger language plpgsql as $$
begin
  insert into erasure_log (subject_type, subject_hash) values (tg_argv[0], cscs_erasure_hash(tg_argv[0], old.id))
    on conflict do nothing;
  return old;
end $$;
drop trigger if exists users_erasure on users;
create trigger users_erasure after delete on users for each row execute function cscs_log_erasure('user');
drop trigger if exists cases_erasure on cases;
create trigger cases_erasure after delete on cases for each row execute function cscs_log_erasure('case');

-- Phase 10 §4: suggestions from a local AI model. Kept apart from evidence and from every verified
-- record: a suggestion is never evidence. A member may dismiss it, or mark it adopted after creating the
-- real record through the ordinary forms (adopted_ref names that record). Only the member sees their own.
create table if not exists ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references rcs_profiles(id) on delete cascade,
  task text not null check (task in ('structure','evidence_candidates','contribution_candidates','institution_compare')),
  model text not null,
  input_sha256 text not null,
  output jsonb not null,
  dropped int not null default 0,
  status text not null default 'unverified' check (status in ('unverified','dismissed','adopted')),
  adopted_ref text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (status <> 'adopted' or adopted_ref is not null)
);
create index if not exists ai_suggestions_profile on ai_suggestions(profile_id, created_at desc);

-- ===================================================================================================
-- Phase 11 · Book VII §5: Intervention-Resistant Operational Shapes, responsibility and succession.
-- Predecessor and successor agents, inherited and non-inherited shapes, predecessor and successor
-- evaluators, criteria changes, responsibility relations (record, present capacity and authority kept
-- apart), capacities before/during/after the handoff, challenge tests, MHEG equivalence and declines are
-- separate records. Nothing here attributes consciousness, personhood or legitimate authority.
-- ===================================================================================================
create table if not exists ir_agents (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  kind text not null check (kind in ('human','machine','composite','ai_model','institution','evaluator_procedure','node')),
  description text,
  substrate text,
  active_from timestamptz not null default now(),
  expired_at timestamptz,
  expiry_reason text,
  data_kind text not null default 'constructed' check (data_kind in ('constructed','fictional','observational')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (expired_at is null or coalesce(trim(expiry_reason),'') <> '')
);
create table if not exists ir_successions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null check (kind in ('agent','evaluator','ai_model','node','institution')),
  predecessor_id uuid not null references ir_agents(id),
  successor_id uuid not null references ir_agents(id),
  predecessor_evaluator_id uuid references ir_agents(id),
  successor_evaluator_id uuid references ir_agents(id),
  scope text not null,
  rule_version text not null,
  status text not null default 'proposed' check (status in ('proposed','handoff','completed','withdrawn')),
  handoff_at timestamptz,
  completed_at timestamptz,
  data_kind text not null default 'constructed' check (data_kind in ('constructed','fictional','observational')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (predecessor_id <> successor_id),
  check (predecessor_evaluator_id is null or successor_evaluator_id is null or predecessor_evaluator_id <> successor_evaluator_id),
  check (kind not in ('evaluator','ai_model') or (predecessor_evaluator_id is not null and successor_evaluator_id is not null))
);
create table if not exists ir_shapes (
  id uuid primary key default gen_random_uuid(),
  succession_id uuid not null references ir_successions(id) on delete cascade,
  shape text not null,
  ms text check (ms is null or ms ~ '^MS([0-9]|10)$'),
  disposition text not null check (disposition in ('inherited','not_inherited','transformed','unresolved')),
  evidence text,
  reason text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (disposition not in ('inherited','transformed') or coalesce(trim(evidence),'') <> ''),
  check (disposition <> 'not_inherited' or coalesce(trim(reason),'') <> '')
);
create table if not exists ir_criteria_changes (
  id uuid primary key default gen_random_uuid(),
  succession_id uuid not null references ir_successions(id) on delete cascade,
  old_criterion text not null,
  new_criterion text not null,
  reason text not null,
  coverage_gaps text not null,
  -- §5: "compare old and new criteria without pretending that an old pass automatically transfers"
  old_pass_transfers boolean not null default false check (not old_pass_transfers),
  evidence text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists ir_responsibility (
  id uuid primary key default gen_random_uuid(),
  succession_id uuid not null references ir_successions(id) on delete cascade,
  relation text not null check (relation in ('causal_contribution','warranted_attribution','normative_answerability','legal_liability','benefit','effective_control','remedy')),
  holder text not null,
  phase text not null check (phase in ('before','during','after')),
  disposition text not null check (disposition in ('inherited','expired','not_inherited','new')),
  record_preserved boolean not null default true,
  current_capacity text not null check (current_capacity in ('present','absent','unresolved')),
  authority text not null check (authority in ('present','absent','unresolved')),
  evidence text,
  reason text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (disposition <> 'expired' or (record_preserved and coalesce(trim(reason),'') <> '' and current_capacity <> 'present')),
  check (disposition not in ('inherited','new') or coalesce(trim(evidence),'') <> ''),
  check (disposition <> 'not_inherited' or coalesce(trim(reason),'') <> '')
);
create table if not exists ir_capacity_checks (
  id uuid primary key default gen_random_uuid(),
  succession_id uuid not null references ir_successions(id) on delete cascade,
  phase text not null check (phase in ('before','during','after')),
  capacity text not null check (capacity in ('receive_claim','adjudicate','fund_remedy','enact')),
  holder text not null,
  status text not null check (status in ('available','unavailable','unresolved','not_observed')),
  evidence text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status not in ('available','unavailable') or coalesce(trim(evidence),'') <> '')
);
create table if not exists ir_challenge_tests (
  id uuid primary key default gen_random_uuid(),
  succession_id uuid not null references ir_successions(id) on delete cascade,
  phase text not null check (phase in ('before','during','after')),
  kind text not null check (kind in ('held_out_challenge','claim_route','intervention')),
  outcome text not null check (outcome in ('pass','fail','not_tested')),
  description text not null,
  evidence text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (outcome = 'not_tested' or coalesce(trim(evidence),'') <> '')
);
create table if not exists ir_equivalence (
  id uuid primary key default gen_random_uuid(),
  succession_id uuid not null references ir_successions(id) on delete cascade,
  condition text not null check (condition in ('normative_authority','effective_contestation','competence_evidence','timely_material_remedy')),
  status text not null check (status in ('met','not_met','unresolved')),
  ground text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status = 'unresolved' or coalesce(trim(ground),'') <> '')
);
create table if not exists ir_declines (
  id uuid primary key default gen_random_uuid(),
  succession_id uuid not null references ir_successions(id) on delete cascade,
  body text not null,
  alternative_route text not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists ir_individuation (
  id uuid primary key default gen_random_uuid(),
  succession_id uuid not null references ir_successions(id) on delete cascade,
  signal text not null,
  joint_operation text not null,
  status text not null default 'open' check (status in ('open','closed')),
  finding text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status = 'open' or coalesce(trim(finding),'') <> '')
);
create table if not exists ir_protections (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  mechanism text not null check (mechanism in ('interlock','compensating_feedback','reserve_alternative_provider','protected_rule')),
  resistance_mode text not null check (resistance_mode in ('passive_protection','active_compensation','adaptation','criterion_revision')),
  target_operation text not null, actor_capability text not null, permitted_intervention text not null, reference_challenge text not null,
  time_support text not null, resource_cost text not null, outcome text not null, fallback text not null, restoration_test text not null,
  correction_path text not null,
  comparison_contract text,
  bearer text not null,
  regime text not null,
  intervention_failed boolean not null default false,
  intervener_had_route boolean,
  contribution text not null default 'unresolved' check (contribution in ('supported','contradicted','unresolved')),
  contribution_evidence text,
  expired_at timestamptz,
  expiry_reason text,
  data_kind text not null default 'constructed' check (data_kind in ('constructed','fictional','observational')),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (contribution = 'unresolved' or coalesce(trim(contribution_evidence),'') <> ''),
  check (expired_at is null or coalesce(trim(expiry_reason),'') <> '')
);

-- Phase 11 §4: MS0–MS10 relations between operational shapes (Book VI §4, Book IV §5.1–5.2) and
-- cross-substrate runs (Book VI §3, §9). Append-only; nothing here is a person-level measure.
create table if not exists qa_relations (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references qa_investigations(id) on delete cascade,
  from_shape text not null check (trim(from_shape) <> ''),
  from_ms text[] not null check (cardinality(from_ms) > 0 and from_ms <@ array['MS0','MS1','MS2','MS3','MS4','MS5','MS6','MS7','MS8','MS9','MS10']),
  to_shape text not null check (trim(to_shape) <> ''),
  to_ms text[] not null check (cardinality(to_ms) > 0 and to_ms <@ array['MS0','MS1','MS2','MS3','MS4','MS5','MS6','MS7','MS8','MS9','MS10']),
  kind text not null check (kind in ('constitution','signal_transmission','causal_contribution','representation','normative_qualification','institutional_execution')),
  status text not null default 'unresolved' check (status in ('supported','contradicted','unresolved','not_observed','not_applicable')),
  coupling text, change_test text, rival text,
  five_s jsonb not null default '{}'::jsonb,
  address_domain text,
  clocks jsonb not null default '{}'::jsonb,
  losses text[] not null default '{}' check (losses <@ array['acquisition','representational','temporal','resolution','relational_omission','access_restriction','replay_deficit']),
  documented boolean not null default false,
  hypothetical boolean not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status not in ('supported','contradicted') or (coalesce(trim(coupling),'') <> '' and coalesce(trim(change_test),'') <> ''
         and coalesce(trim(rival),'') <> '' and coalesce(trim(address_domain),'') <> '' and coalesce(trim(five_s->>'sensitivity'),'') <> '')),
  check (hypothetical or not (from_ms && array['MS9','MS10'] or to_ms && array['MS9','MS10']) or documented)
);
create index if not exists qa_relations_inv on qa_relations(investigation_id, created_at);

create table if not exists qa_substrate_runs (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references qa_investigations(id) on delete cascade,
  feature text not null check (feature ~ '^C(0[1-9]|1[0-9]|20)$'),
  task text not null check (trim(task) <> ''),
  substrate text not null check (substrate in ('quantum','classical','neuromorphic','biological')),
  execution text not null check (execution in ('hardware_reported','classical_simulation','software_circuit','not_executed')),
  outcome text not null check (outcome in ('retained','transformed','expired','unresolved')),
  interval_label text not null check (trim(interval_label) <> ''),
  disturbances text not null check (trim(disturbances) <> ''),
  evidence text, device_evidence text, ethics_reference text, previous_positive text,
  rivals_excluded text[] not null default '{}' check (rivals_excluded <@ array['invisibility','inactivity','displacement']),
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (outcome = 'unresolved' or coalesce(trim(evidence),'') <> ''),
  check (execution <> 'not_executed' or outcome = 'unresolved'),
  check (execution <> 'hardware_reported' or coalesce(trim(device_evidence),'') <> ''),
  check (substrate <> 'biological' or execution = 'not_executed' or (execution = 'hardware_reported' and coalesce(trim(ethics_reference),'') <> '')),
  check (not (substrate = 'quantum' and execution = 'software_circuit')),
  check (outcome <> 'expired' or (coalesce(trim(previous_positive),'') <> '' and rivals_excluded @> array['invisibility','inactivity','displacement']))
);
create index if not exists qa_substrate_runs_inv on qa_substrate_runs(investigation_id, feature, created_at);

do $$ declare t text; begin
  foreach t in array array['qa_relations','qa_substrate_runs'] loop
    execute format('drop trigger if exists %1$s_append_only on %1$s', t);
    execute format('create trigger %1$s_append_only before update or delete on %1$s for each row execute function rcs_msoi_guard()', t);
  end loop;
end $$;

-- Phase 11 §6: Book I Appendix, Schedules A and B. Drafts and case audits only: there is no column for a
-- signature, an execution date or a binding status, and nothing here is a contract. Versions are
-- append-only; a correction is a new version with its reason, and earlier versions stay readable.
create table if not exists sch_documents (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  kind text not null check (kind in ('A','B')),
  title text not null check (trim(title) <> ''),
  data_kind text not null default 'constructed' check (data_kind in ('constructed','fictional','real')),
  owner_id uuid not null references rcs_profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists sch_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references sch_documents(id) on delete cascade,
  version int not null check (version >= 1),
  content jsonb not null,
  reason text,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, version),
  check (version = 1 or coalesce(trim(reason),'') <> '')
);
drop trigger if exists sch_versions_append_only on sch_versions;
create trigger sch_versions_append_only before update or delete on sch_versions for each row execute function rcs_msoi_guard();

-- Phase 11 §8: local AI models as IROS agents. A model must be registered (an ai_model agent) before its
-- output is kept; once its agent expires (directly, or by a completed ai_model succession) it is refused.
-- Suggestions name the model record they came from. No model is downloaded or contacted by this schema.
create table if not exists ai_models (
  id uuid primary key default gen_random_uuid(),
  name text not null check (trim(name) <> ''),
  digest text,
  agent_id uuid not null unique references ir_agents(id) on delete restrict,
  registered_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists ai_models_name_digest on ai_models(name, coalesce(digest, ''));
alter table ai_suggestions add column if not exists model_id uuid references ai_models(id) on delete set null;
do $$ begin
  alter table ai_suggestions drop constraint if exists ai_suggestions_task_check;
  alter table ai_suggestions add constraint ai_suggestions_task_check check (task in ('structure','evidence_candidates','contribution_candidates','institution_compare','shape_candidates',
    'msoi_candidates','rsrs_allocation_candidates','threshold_evidence_candidates','rule_conflict_candidates','falsification_candidates'));
end $$;

-- Phase 11: ledger record types (end of the Phase 11 section).
do $$ begin
  alter table rcs_ledger drop constraint if exists rcs_ledger_record_type_check;
  alter table rcs_ledger add constraint rcs_ledger_record_type_check check (record_type in
    ('evidence','version','verification','vote','proposal','rule_version','attribution','relation_claim','audit_item','pledge','rdt_observation','participation',
     'cx_attestation','cx_reference','cx_threshold_finding','cx_expiry_case','cx_gate_report','cx_commitment',
     'rs_operation','rs_capability_test','rs_assignment','rs_event','rs_contract','rs_round',
     'pr_wdt_run','pr_observation','pr_line_action','pr_time_account',
     'po_evidence','po_restriction','po_review','po_finding','po_delivery','po_obligation',
     'qa_investigation','qa_claim','qa_dependency','ix_run',
     'ir_succession','ir_shape','ir_criteria_change','ir_responsibility','ir_capacity_check','ir_challenge_test','ir_protection',
     'qa_relation','qa_substrate_run','sch_version'));
end $$;

-- Phase 11 §2: RDT / CDT / RSRS dynamics. A series re-runs the scheduler on each round's input with the
-- contributor group and with the provider withdrawn. States are per operation and register; nothing
-- refers to a person, and there is deliberately no column through which a finding could act on one.
create table if not exists th_series (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z][A-Z0-9-]{1,40}$'),
  problem_id uuid not null references rs_problems(id) on delete cascade,
  contributor_bearers text[] not null check (cardinality(contributor_bearers) > 0),
  provider_owner text not null,
  essential_ops text[] not null default '{}',
  floor int not null default 1 check (floor >= 0),
  relative numeric not null default 0.95 check (relative > 0 and relative <= 1),
  window_steps int not null default 3 check (window_steps between 1 and 24),
  dependence_tolerance numeric not null default 0.05 check (dependence_tolerance >= 0),
  rdt_study_id uuid references cx_threshold_studies(id) on delete set null,
  cdt_study_id uuid references cx_threshold_studies(id) on delete set null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists th_steps (
  id uuid primary key default gen_random_uuid(),
  series_id uuid not null references th_series(id) on delete cascade,
  t int not null check (t >= 0),
  round_id uuid references rs_rounds(id) on delete set null,
  policy text not null,
  declared jsonb not null,
  state jsonb not null,
  created_by uuid references rcs_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (series_id, t)
);

-- Phase 10 §8: Public Synthetic Demo. The application passes its service mode to every database session
-- (cscs.mode). In synthetic_demo nothing can be stored as real or observational: the label is forced to
-- synthetic (or constructed) on every table that carries data_kind, whatever the request said.
create or replace function cscs_demo_data_kind() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('cscs.mode', true), '') = 'synthetic_demo' then
    if new.data_kind = 'real' then new.data_kind := 'synthetic';
    elsif new.data_kind = 'observational' then new.data_kind := 'constructed';
    end if;
  end if;
  return new;
end $$;
do $$ declare t text;
begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables tb
             on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
            where c.table_schema = 'public' and c.column_name = 'data_kind' loop
    execute format('drop trigger if exists cscs_demo_data_kind on %I', t);
    execute format('create trigger cscs_demo_data_kind before insert or update of data_kind on %I for each row execute function cscs_demo_data_kind()', t);
  end loop;
end $$;
