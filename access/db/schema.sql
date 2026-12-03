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
  role text not null check (role in ('platform_admin','researcher','org_admin','caseworker','viewer')),
  org_id uuid references organizations(id) on delete cascade,
  failed_logins int not null default 0,
  locked_until timestamptz,
  disabled boolean not null default false,
  created_at timestamptz not null default now(),
  constraint org_role_needs_org check (
    (role in ('org_admin','caseworker','viewer') and org_id is not null)
    or (role in ('platform_admin','researcher'))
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
