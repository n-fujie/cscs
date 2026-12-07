/**
 * Seeds Research Credit Sharing with FICTIONAL researchers, institutions and works.
 * Every profile, entity and work is data_kind = 'synthetic'. No real person, institution or
 * publication is represented, and nothing here is evidence of real misconduct.
 * Logins: <handle>@demo.cscs.test with DEMO_PASSWORD from .env.local.
 *   npm run db:seed:rcs
 */
import { createHash, randomBytes } from "node:crypto";
import { Client } from "pg";
import { hashPassword } from "../src/lib/auth/password";
import { record } from "../src/lib/rcs/ledger-core";

const url = process.env.DATABASE_URL;
const password = process.env.DEMO_PASSWORD;
if (!url) throw new Error("DATABASE_URL is not set");
if (!password || password.length < 12) throw new Error("DEMO_PASSWORD (12+ chars) must be set in .env.local");

const db = new Client({ connectionString: url, ssl: process.env.DATABASE_SSL === "require" ? { rejectUnauthorized: false } : undefined });
await db.connect();
if ((await db.query(`select 1 from rcs_profiles where data_kind = 'synthetic' limit 1`)).rowCount) {
  console.log("RCS demo data already present; nothing to do");
  await db.end();
  process.exit(0);
}

const c = db as unknown as import("pg").PoolClient;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const one = async <T = { id: string },>(sql: string, p: unknown[]) => (await db.query(sql, p)).rows[0] as T;
const hash = await hashPassword(password);
await db.query("begin");

async function person(handle: string, name: string, affiliation: string | null) {
  const u = await one(`insert into users (email, password_hash, display_name, role) values ($1,$2,$3,'rcs_member') returning id`, [`${handle}@demo.cscs.test`, hash, name]);
  const p = await one(`insert into rcs_profiles (user_id, handle, display_name, affiliation, data_kind, created_at) values ($1,$2,$3,$4,'synthetic', now() - interval '90 days') returning id`, [u.id, handle, name, affiliation]);
  return p.id;
}
const P = {
  aiko: await person("aiko-sato", "Aiko Sato (fictional)", "Independent researcher"),
  marcus: await person("marcus-lee", "Marcus Lee (fictional)", "Northfield University (fictional)"),
  nadia: await person("nadia-k", "Nadia Karimi (fictional)", "Southgate Institute (fictional)"),
  tomas: await person("tomas-r", "Tomás Ruiz (fictional)", null),
  lena: await person("lena-ward", "Lena Ward (fictional)", "Northfield University (fictional)"),
  oskar: await person("oskar-b", "Oskar Berg (fictional)", "Eastvale Lab (fictional)"),
};

const entity = async (kind: string, name: string) => (await one(`insert into rcs_entities (kind, name, created_by, data_kind) values ($1,$2,$3,'synthetic') returning id`, [kind, name, P.aiko])).id;
const E = { llm: await entity("ai_system", "Fictional LLM-A"), compute: await entity("facility", "Northfield Compute Facility (fictional)"), fund: await entity("funder", "Open Science Fund (fictional)") };

async function work(owner: string, kind: string, title: string, summary: string, visibility: string, file?: string) {
  const w = await one(`insert into rcs_works (owner_id, kind, title, summary, visibility, license, data_kind) values ($1,$2,$3,$4,$5,'CC BY 4.0','synthetic') returning id`, [owner, kind, title, summary, visibility]);
  if (file) {
    const v = await one(`insert into rcs_work_versions (work_id, sha256, byte_size, file_name, registered_by) values ($1,$2,$3,$4,$5) returning id::text id`, [w.id, sha(file), file.length, `${kind}.txt`, owner]);
    await record(c, "version", v.id);
  }
  return w.id;
}
const W = {
  theory: await work(P.aiko, "theory", "Collective recourse under scarce housing stock", "A fictional theory: approvals do not restore access when stock is scarce.", "members", "fictional theory draft v1"),
  model: await work(P.nadia, "mathematical_model", "Parallel derivation of recourse thresholds", "A fictional model reached independently of the theory above.", "members", "fictional model v1"),
  code: await work(P.marcus, "source_code", "Synthetic panel simulation code", "Fictional code for a synthetic panel. Public demo record.", "public", "fictional code v1"),
  notes: await work(P.tomas, "dataset", "Unpublished field notes (private)", "Visible only to its owner.", "private", "fictional private notes"),
};

const contribution = async (work: string, ctype: string, description: string, by: string, who: { profile?: string; entity?: string; label?: string }, confirmedBy?: string) =>
  (await one(`insert into rcs_contributions (work_id, contributor_profile_id, contributor_entity_id, contributor_label, ctype, description, claimed_by, status, confirmed_by, confirmed_at)
              values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [work, who.profile ?? null, who.entity ?? null, who.label ?? null, ctype, description, by, confirmedBy ? "confirmed" : "claimed", confirmedBy ?? null, confirmedBy ? new Date() : null])).id;
await contribution(W.theory, "conceptual", "Formulated the theory", P.aiko, { profile: P.aiko });
await contribution(W.theory, "experimental", "Ran the synthetic panel", P.marcus, { profile: P.marcus }, P.aiko);
await contribution(W.theory, "critical", "Identified the scarcity failure mode", P.aiko, { profile: P.lena });
await contribution(W.theory, "infrastructure", "Compute time", P.aiko, { entity: E.compute });
await contribution(W.theory, "financial", "Small research grant", P.aiko, { entity: E.fund });
await contribution(W.code, "computational", "Wrote the simulation", P.marcus, { profile: P.marcus });
await db.query(`insert into rcs_ai_usage (work_id, entity_id, purpose, extent, recorded_by) values ($1,$2,'Language editing of the draft','minor_assistance',$3)`, [W.theory, E.llm, P.aiko]);
await db.query(`insert into rcs_work_relations (from_work, to_work, relation, note, created_by) values ($1,$2,'independent_discovery','Reached without access to each other (fictional)', $3)`, [W.theory < W.model ? W.theory : W.model, W.theory < W.model ? W.model : W.theory, P.nadia]);
await db.query(`insert into rcs_work_relations (from_work, to_work, relation, created_by) values ($1,$2,'builds_on',$3)`, [W.code, W.theory, P.marcus]);

async function evidence(work: string, owner: string, cls: string, kind: string, description: string, path: string, extra: Record<string, unknown> = {}) {
  const e = await one(`insert into rcs_evidence (work_id, owner_id, evidence_class, kind, description, sha256, reference, acquisition_path, ts_authority, ts_value, visibility, salt)
                       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'members',$11) returning id`,
    [work, owner, cls, kind, description, extra.sha ?? null, extra.ref ?? null, path, extra.tsa ?? null, extra.tsv ?? null, randomBytes(16).toString("hex")]);
  await record(c, "evidence", e.id);
}
await evidence(W.theory, P.aiko, "original", "original_hash", "Hash of the first full draft", "Computed locally by the author", { sha: sha("fictional theory draft v1") });
await evidence(W.theory, P.aiko, "original", "timestamp_proof", "Timestamp token for the first draft", "Issued by a fictional timestamp authority", { sha: sha("fictional theory draft v1"), tsa: "Fictional TSA", tsv: "2026-10-01T09:00:00Z" });
await evidence(W.code, P.marcus, "original", "git_commit", "Initial commit of the simulation", "Copied from the fictional repository log", { ref: "0f1e2d3 (fictional)" });
await evidence(W.theory, P.lena, "ai_inference", "citation", "A model flagged a resemblance to an older fictional text", "Model output, unverified");

const reqId = (await one(`insert into rcs_verification_requests (work_id, target_type, target_id, kind, question, requested_by) values ($1,'work',$1,'reproduction','Does the synthetic panel reproduce the scarcity result?',$2) returning id`, [W.theory, P.aiko])).id;
async function verify(by: string, outcome: string, method: string, independent: boolean, issues: string[], coi?: string) {
  const v = await one(`insert into rcs_verifications (request_id, verifier_id, outcome, method, coi_declared, coi_statement, independent, independence_issues) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [reqId, by, outcome, method, !!coi, coi ?? null, independent, issues]);
  await record(c, "verification", v.id);
}
await verify(P.nadia, "supports", "Re-ran the panel from the archived seed", true, []);
await verify(P.oskar, "supports", "Independent re-implementation", true, []);
await verify(P.lena, "supports", "Checked the figures", false, ["contributor", "coi_declared"], "Named contributor; same university as a co-contributor");
await db.query(`insert into rcs_verification_requests (work_id, target_type, target_id, kind, question, requested_by) values ($1,'work',$1,'counterevidence','The threshold in section 2 looks inconsistent with the panel (fictional)',$2)`, [W.model, P.oskar]);

async function rule(code: string, title: string, body: string) {
  const r = await one(`insert into rcs_rule_versions (code, version, title, body, status, founding, review_at, expires_at) values ($1,1,$2,$3,'active',true, now() + interval '180 days', now() + interval '365 days') returning id`, [code, title, body]);
  await record(c, "rule_version", r.id);
}
await rule("VER-1", "Two independent verifiers", "A claim is “supported” only when at least two independent verifiers from at least two affiliation groups support it and no independent verifier disputes it.");
await rule("CREDIT-1", "No single score", "Research credit is recorded as separate, time-bounded states. They are never combined into one value or ranking.");
await rule("PART-1", "No automatic exclusion", "No credit state is used to refuse or restrict participation automatically.");
await rule("GOV-1", "Legitimacy of rule changes", "A rule changes only after deliberation, quorum, a two-thirds majority, answered objections and no open appeals, first on trial and then on confirmation.");
await rule("PRIV-1", "No training on private records", "Private and member-only records are not used to train AI models.");

const prop = (await one(`insert into rcs_proposals (kind, target_code, title, proposed_body, reason, impact_assessment, proposer_id, deliberation_ends_at)
  values ('amend','VER-1','Three independent verifiers','A claim is “supported” only with three independent verifiers from two groups.','Fewer false positives in small fields (fictional)','Slower verification; small fields may wait longer', $1, now() + interval '5 days') returning id`, [P.nadia])).id;
await record(c, "proposal", prop);
const obj = (await one(`insert into rcs_proposal_comments (proposal_id, author_id, kind, body) values ($1,$2,'objection','Researchers in small fields will wait indefinitely') returning id`, [prop, P.tomas])).id;
await db.query(`insert into rcs_proposal_comments (proposal_id, author_id, kind, body, responds_to) values ($1,$2,'response','A waiver route for fields with fewer than five active members',$3)`, [prop, P.marcus, obj]);
await db.query(`insert into rcs_proposal_comments (proposal_id, author_id, kind, body) values ($1,$2,'minority_opinion','Keep two verifiers; add a review after one year')`, [prop, P.tomas]);
for (const [who, choice] of [[P.nadia, "yes"], [P.marcus, "yes"], [P.tomas, "no"]] as const) {
  await db.query(`insert into rcs_votes (proposal_id, round, voter_id, choice) values ($1,1,$2,$3)`, [prop, who, choice]);
  await record(c, "vote", `${prop}:1:${who}`);
}

await db.query("commit");
await db.end();
console.log("RCS demo seeded: 6 fictional researchers (<handle>@demo.cscs.test), 4 works, 5 founding rules, 1 open proposal.");
