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
const phase1Present = !!(await db.query(`select 1 from rcs_profiles where data_kind = 'synthetic' limit 1`)).rowCount;
const phase2Present = !!(await db.query(`select 1 from rcs_opportunities where data_kind = 'synthetic' limit 1`)).rowCount;
if (phase1Present && phase2Present) {
  console.log("RCS demo data already present; nothing to do");
  await db.end();
  process.exit(0);
}

const c = db as unknown as import("pg").PoolClient;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const one = async <T = { id: string },>(sql: string, p: unknown[]) => (await db.query(sql, p)).rows[0] as T;
const hash = await hashPassword(password);
await db.query("begin");

async function rule(code: string, title: string, body: string, params: Record<string, number> = {}) {
  const r = await one(`insert into rcs_rule_versions (code, version, title, body, status, founding, review_at, expires_at, params) values ($1,1,$2,$3,'active',true, now() + interval '180 days', now() + interval '365 days', $4) returning id`, [code, title, body, JSON.stringify(params)]);
  await record(c, "rule_version", r.id);
}

if (!phase1Present) {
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

  await rule("VER-1", "Two independent verifiers", "A claim is “supported” only when at least two independent verifiers from at least two affiliation groups support it and no independent verifier disputes it.", { supportedMinVerifiers: 2, supportedMinGroups: 2, rotationLimit: 3, newAccountDays: 30 });
  await rule("CREDIT-1", "No single score", "Research credit is recorded as separate, time-bounded states. They are never combined into one value or ranking.", { counterevidenceResponseDays: 30, dimensionValidityDays: 1095 });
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
}

// ---------- Phase 2 (fictional) ----------
if (!phase2Present) {
  const pid = async (h: string) => (await one(`select id from rcs_profiles where handle = $1`, [h])).id;
  const wid = async (t: string) => (await one(`select id from rcs_works where title = $1`, [t])).id;
  const P = { aiko: await pid("aiko-sato"), marcus: await pid("marcus-lee"), nadia: await pid("nadia-k"), tomas: await pid("tomas-r"), lena: await pid("lena-ward"), oskar: await pid("oskar-b") };
  const W = { theory: await wid("Collective recourse under scarce housing stock"), model: await wid("Parallel derivation of recourse thresholds"), code: await wid("Synthetic panel simulation code") };
  const llm = (await one(`select id from rcs_entities where name = 'Fictional LLM-A'`, [])).id;
  const entity = async (kind: string, name: string) => (await one(`insert into rcs_entities (kind, name, created_by, data_kind) values ($1,$2,$3,'synthetic') returning id`, [kind, name, P.marcus])).id;
  const E = {
    gpu: await entity("compute", "Northfield GPU Cluster (fictional)"),
    scope: await entity("instrument", "Cryo-EM Microscope K-3 (fictional)"),
    autolab: await entity("autonomous_lab", "Autolab Rig 2 (fictional)"),
    cells: await entity("biological_substrate", "Cell line FX-12 (fictional)"),
  };

  for (const [code, title, body, params] of [
    ["GUAR-1", "Collective guarantee without money", "A guarantee counts only with independent guarantors from separate groups. Guarantors commit time or support, never money. Withdrawal takes effect after notice so the guarantee can be replaced.", { guaranteeMinGuarantors: 2, guaranteeMinGroups: 2, guarantorMaxActivePledges: 3, guaranteeMaxDays: 365, pledgeWithdrawalNoticeDays: 30 }],
    ["OPP-1", "Places are held, not lost", "A paused or reserved place is held for a stated period. Expiry of a credit state never removes past contributions.", { pauseHoldDays: 90, reservationHoldDays: 14 }],
    ["AUDIT-1", "Unverified claims stay private", "Utilization audits stay private to the parties and reviewers until independent findings, a hearing of the respondent, decided objections and the claimant's consent.", { auditMinReviewers: 2, auditRespondentDays: 30 }],
  ] as const) await rule(code, title, body, params as Record<string, number>);
  const snap = JSON.stringify({ supportedMinVerifiers: 2, supportedMinGroups: 2, rotationLimit: 3, newAccountDays: 30, counterevidenceResponseDays: 30, dimensionValidityDays: 1095, guaranteeMinGuarantors: 2, guaranteeMinGroups: 2, guarantorMaxActivePledges: 3, guaranteeMaxDays: 365, pledgeWithdrawalNoticeDays: 30, pauseHoldDays: 90, reservationHoldDays: 14, auditMinReviewers: 2, auditRespondentDays: 30 });

  // Six separate relations, human and non-human. None is derived from another.
  const attr = async (work: string, relation: string, holder: { profile?: string; entity?: string; label?: string }, description: string, basis: string, rule: string | null, interval: string | null, by: string) => {
    const a = await one(`insert into rcs_attributions (work_id, relation, holder_profile_id, holder_entity_id, holder_label, description, basis, rule_reference, msoi_interval, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [work, relation, holder.profile ?? null, holder.entity ?? null, holder.label ?? null, description, basis, rule, interval, by]);
    await record(c, "attribution", a.id);
  };
  await attr(W.theory, "causal", { entity: llm }, "Drafted alternative proofs of the second lemma that were then checked by hand (fictional).", "Prompt and output logs kept with the draft (fictional).", null, "MS6", P.aiko);
  await attr(W.theory, "epistemic", { profile: P.aiko }, "Formulated the scarcity argument and decided which proofs to keep (fictional).", "Dated drafts (fictional).", null, "MS7", P.aiko);
  await attr(W.theory, "legal_authorship", { profile: P.aiko }, "Author of the text (fictional).", "Registration record (fictional).", "Copyright law of the author's jurisdiction (fictional record)", null, P.aiko);
  await attr(W.theory, "responsibility", { profile: P.aiko }, "Answers for the claims made in the text (fictional).", "Statement in the draft (fictional).", "CSCS responsibility statement (fictional)", null, P.aiko);
  await attr(W.code, "causal", { entity: E.gpu }, "Ran the synthetic panel simulations (fictional).", "Job logs (fictional).", null, "MS6", P.marcus);
  await attr(W.code, "causal", { entity: E.autolab }, "Generated the calibration runs without human intervention (fictional).", "Rig run log (fictional).", null, null, P.marcus);
  await attr(W.code, "ownership", { label: "Northfield University (fictional)" }, "Holds the rights in the code under the employment contract (fictional).", "Contract clause (fictional).", "Employment contract, clause 7 (fictional)", null, P.marcus);
  await attr(W.code, "economic_entitlement", { profile: P.marcus }, "Entitled to a share of any licence income (fictional).", "Institutional policy (fictional).", "Northfield revenue-sharing policy (fictional)", null, P.marcus);
  await attr(W.model, "causal", { entity: E.scope }, "Produced the images the model was fitted to (fictional).", "Instrument booking record (fictional).", null, "MS6", P.nadia);
  await attr(W.model, "causal", { entity: E.cells }, "Biological material the measurements were taken from (fictional).", "Material transfer record (fictional).", null, null, P.nadia);

  // Similarity and independent discovery are separate claims; neither implies use.
  const claim = async (from: string, to: string, aspect: string, basis: string, by: string) => {
    const r = await one(`insert into rcs_relation_claims (from_work, to_work, aspect, basis, asserted_by) values ($1,$2,$3,$4,$5) returning id`, [from, to, aspect, basis, by]);
    await record(c, "relation_claim", r.id);
  };
  await claim(W.model, W.theory, "similarity", "Both derive the same threshold form (fictional).", P.aiko);
  await claim(W.model, W.theory, "independent_discovery", "Derived from a different starting point; no access to the theory draft before publication (asserted, fictional).", P.nadia);

  // Opportunities, a guarantee and participations.
  const opp = async (kind: string, title: string, description: string, provider: string, capacity: number, required: string[], days: number, conditions: string) =>
    (await one(`insert into rcs_opportunities (kind, title, description, provider_id, capacity, required_states, access_conditions, closes_at, params_snapshot, data_kind) values ($1,$2,$3,$4,$5,$6,$7, now() + ($8 || ' days')::interval, $9, 'synthetic') returning id`,
      [kind, title, description, provider, capacity, JSON.stringify(required), conditions, String(days), snap])).id;
  const O = {
    scope: await opp("instrument_time", "Cryo-EM time, spring block (fictional)", "Two sessions of instrument time for independent researchers.", P.marcus, 2, ["reproducibility"], 60, "On site at Northfield; training session first."),
    mentor: await opp("mentoring", "Methods mentoring circle (fictional)", "Monthly meetings on reproducible methods.", P.lena, 4, [], 120, "Online; English or Japanese."),
  };
  const g = (await one(`insert into rcs_guarantees (beneficiary_id, opportunity_id, kind, purpose, scope, expires_at, params_snapshot, created_by) values ($1,$2,'endorsement',$3,$4, now() + interval '180 days', $5, $1) returning id`,
    [P.tomas, O.scope, "Instrument time before a reproduction record exists (fictional)", "Guarantors answer for safe use of the instrument and for returning the slot if unused. They do not answer for the research results. No money is involved.", snap])).id;
  for (const [who, what] of [[P.aiko, "One hour a week of supervision during sessions"], [P.oskar, "Review of the session plan"]] as const) {
    const pl = await one(`insert into rcs_guarantee_pledges (guarantee_id, guarantor_id, commitment, hours_per_month) values ($1,$2,$3,4) returning id`, [g, who, what]);
    await record(c, "pledge", pl.id);
  }
  const part = async (o: string, who: string, path: string, status: string, hold: string | null, extra: { guarantee?: string; assistant?: string } = {}) => {
    const p = await one(`insert into rcs_participations (opportunity_id, profile_id, path, guarantee_id, assisted_by, status, hold_until) values ($1,$2,$3,$4,$5,$6, $7::timestamptz) returning id`,
      [o, who, path, extra.guarantee ?? null, extra.assistant ?? null, status, hold]);
    await db.query(`insert into rcs_participation_events (participation_id, actor_id, from_status, to_status) values ($1,$2,null,'reserved')`, [p.id, who]);
    if (status !== "reserved") await db.query(`insert into rcs_participation_events (participation_id, actor_id, from_status, to_status) values ($1,$2,'reserved',$3)`, [p.id, who, status]);
    await record(c, "participation", p.id);
  };
  await part(O.scope, P.tomas, "guarantee", "reserved", new Date(Date.now() + 14 * 86400000).toISOString(), { guarantee: g });
  await part(O.mentor, P.nadia, "eligibility", "paused", new Date(Date.now() + 90 * 86400000).toISOString());
  await part(O.mentor, P.oskar, "assistance", "active", null, { assistant: P.lena });

  // A private draft audit: an unverified claim, visible only to its claimant.
  await one(`insert into rcs_audits (claimant_id, work_id, concern, respondent_label, summary, ghost_conditions, params_snapshot) values ($1,$2,'uncredited_use',$3,$4,$5,$6) returning id`,
    [P.aiko, W.theory, "Fictional Analytics Co.", "A product description closely resembles the theory. Similarity alone shows neither access nor use; this draft collects what would have to be shown (fictional).", ["return_deficit"], snap]);

  // RDT: three separate axes for one fictional researcher, kept private.
  for (const [axis, status, level, description] of [
    ["technical_substitutability", "supported", "B_structural_inference", "An AI system can now draft the literature summaries this role used to produce (fictional)."],
    ["economic_incentive", "unresolved", "B_structural_inference", "The lab's budget review lists summary work as a saving (fictional)."],
    ["actual_exclusion", "not_observed", "A_documented", "The contract was renewed; no exclusion has happened (fictional)."],
  ] as const) {
    const r = await one(`insert into rcs_rdt_observations (subject_id, axis, context, institution, status, evidence_level, description, recorded_by) values ($1,$2,'Research assistant role (fictional)','Eastvale Lab (fictional)',$3,$4,$5,$1) returning id`, [P.oskar, axis, status, level, description]);
    await record(c, "rdt_observation", r.id);
  }

  // One unused invitation (the code is random and not printed; only its hash is stored).
  await db.query(`insert into rcs_invitations (code_hash, inviter_id, note, expires_at) values ($1,$2,'demo invitation (fictional)', now() + interval '14 days')`,
    [createHash("sha256").update("rcs-invite:" + randomBytes(18).toString("base64url")).digest("hex"), P.aiko]);
}
await db.query("commit");
await db.end();
console.log(`RCS demo seeded${phase1Present ? " (Phase 2 additions)" : ""}: fictional researchers (<handle>@demo.cscs.test), works, founding rules, attributions, opportunities, a guarantee, a private audit draft and RDT observations.`);
