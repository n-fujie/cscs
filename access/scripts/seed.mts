/**
 * Seeds two clearly labelled demo organisations with synthetic cases.
 * Every seeded case, guarantor and cost is data_kind = 'synthetic'.
 * Logins use DEMO_PASSWORD from .env.local (never committed).
 *   npm run db:seed
 */
import { Client } from "pg";
import { hashPassword } from "../src/lib/auth/password";

const url = process.env.DATABASE_URL;
const password = process.env.DEMO_PASSWORD;
if (!url) throw new Error("DATABASE_URL is not set");
if (!password || password.length < 12) throw new Error("DEMO_PASSWORD (12+ chars) must be set in .env.local");

const db = new Client({ connectionString: url, ssl: process.env.DATABASE_SSL === "require" ? { rejectUnauthorized: false } : undefined });
await db.connect();

const existing = await db.query(`select 1 from organizations where name like 'DEMO %' limit 1`);
if (existing.rowCount) {
  console.log("demo data already present; nothing to do");
  await db.end();
  process.exit(0);
}

const hash = await hashPassword(password);
await db.query("begin");

async function org(name: string, kind: string) {
  const { rows } = await db.query<{ id: string }>(`insert into organizations (name, kind, data_kind) values ($1,$2,'synthetic') returning id`, [name, kind]);
  return rows[0].id;
}
async function user(email: string, name: string, role: string, orgId: string | null) {
  const { rows } = await db.query<{ id: string }>(
    `insert into users (email, password_hash, display_name, role, org_id) values ($1,$2,$3,$4,$5) returning id`,
    [email, hash, name, role, orgId],
  );
  return rows[0].id;
}

const a = await org("DEMO 居住支援法人A（合成データ）", "housing_support");
const b = await org("DEMO 管理会社B（合成データ）", "property_manager");

const adminA = await user("admin-a@demo.cscs.test", "Demo Admin A", "org_admin", a);
const workerA = await user("caseworker-a@demo.cscs.test", "Demo Caseworker A", "caseworker", a);
await user("viewer-a@demo.cscs.test", "Demo Viewer A", "viewer", a);
const adminB = await user("admin-b@demo.cscs.test", "Demo Admin B", "org_admin", b);
await user("researcher@demo.cscs.test", "Demo Researcher", "researcher", null);
await user("operator@demo.cscs.test", "Demo Operator", "platform_admin", null);

const iso = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

type Seed = { ref: string; body: string; applied: number; refused: number; reason: string; text?: string; appeal?: string; corr: string; moved?: number };
const casesA: Seed[] = [
  { ref: "A-0001", body: "保証会社X（架空）", applied: -40, refused: -35, reason: "unknown", appeal: "procedure", corr: "requested" },
  { ref: "A-0002", body: "管理会社Y（架空）", applied: -60, refused: -55, reason: "stated", text: "雇用形態（業務委託）", appeal: "alternative_conditions", corr: "corrected" },
  { ref: "A-0003", body: "保証会社Z（架空）", applied: -90, refused: -85, reason: "stated", text: "過去の滞納記録", appeal: "information_error", corr: "corrected", moved: -20 },
  { ref: "A-0004", body: "管理会社Y（架空）", applied: -10, refused: -7, reason: "not_disclosed", corr: "none" },
];

for (const s of casesA) {
  const { rows } = await db.query<{ id: string }>(
    `insert into cases (org_id, ref_code, data_kind, status, screening_body, applied_on, refused_on, reason_status, refusal_reason, appeal_type, correction_status, moved_in_on, created_by,
                        evidence_submitted_at, reason_acknowledged_at, material_access_restored_at, retained_30)
     values ($1,$2,'synthetic',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
    [a, s.ref, s.moved !== undefined ? "housed" : "open", s.body, iso(s.applied), iso(s.refused), s.reason, s.text ?? null, s.appeal ?? null, s.corr,
      s.moved !== undefined ? iso(s.moved) : null, workerA,
      s.appeal ? new Date(Date.now() - 30 * 86_400_000) : null,
      s.corr === "corrected" ? new Date(Date.now() - 25 * 86_400_000) : null,
      s.moved !== undefined ? new Date(Date.now() + s.moved * 86_400_000) : null,
      "pending"],
  );
  const id = rows[0].id;
  await db.query(`insert into case_events (case_id, org_id, kind, note, actor_user_id) values ($1,$2,'created','seed (synthetic)',$3)`, [id, a, workerA]);
  if (s.moved === undefined) {
    await db.query(`insert into case_deadlines (case_id, org_id, kind, clock, due_on) values ($1,$2,'eviction','bodily',$3), ($1,$2,'re_review','system',$4)`, [id, a, iso(12), iso(30)]);
  }
}

const { rows: g } = await db.query<{ id: string }>(
  `insert into guarantors (org_id, name, cap_total_yen, cap_per_case_yen, term_months, reserve_yen) values ($1,'DEMO 共同保証プール（合成）',4200000,300000,24,500000) returning id`,
  [a],
);
const { rows: c1 } = await db.query<{ id: string }>(`select id from cases where org_id = $1 and ref_code = 'A-0003'`, [a]);
await db.query(
  `insert into guarantee_allocations (org_id, guarantor_id, case_id, amount_yen, term_end, idempotency_key, created_by) values ($1,$2,$3,240000,$4,'seed-allocation-0001',$5)`,
  [a, g[0].id, c1[0].id, iso(700), adminA],
);
await db.query(
  `insert into cost_records (org_id, case_id, kind, amount_yen, provided_by, borne_by, benefited, decision_holder, new_dependency, persistence_condition, data_kind, created_by)
   values ($1,$2,'funding',240000,'共同保証プール（合成）',null,'入居者・貸主','居住支援法人A','保証プールへの依存','保証期間中の家賃支払い','synthetic',$3)`,
  [a, c1[0].id, adminA],
);
const { rows: gi } = await db.query<{ id: string }>(
  `insert into governance_items (org_id, title, description, category, data_kind, created_by)
   values ($1,'業務委託契約の収入証明を審査で受け入れる','雇用契約書のみを求める規則が、フリーランスの申込を繰り返し排除している。','rule_change','synthetic',$2) returning id`,
  [a, adminA],
);
for (const st of ["proposal", "objection", "response", "decision"]) {
  await db.query(`insert into governance_steps (item_id, org_id, stage, note, actor_label, created_by) values ($1,$2,$3,'(synthetic)','demo',$4)`, [gi[0].id, a, st, adminA]);
}

await db.query(
  `insert into cases (org_id, ref_code, data_kind, screening_body, applied_on, refused_on, reason_status, created_by) values ($1,'B-0001','synthetic','管理会社W（架空）',$2,$3,'unknown',$4)`,
  [b, iso(-15), iso(-12), adminB],
);

await db.query("commit");
await db.end();
console.log("seeded demo organisations A and B (synthetic). Logins: *@demo.cscs.test with DEMO_PASSWORD from .env.local");
