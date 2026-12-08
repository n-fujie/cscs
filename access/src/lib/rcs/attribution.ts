import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { canSeeWork } from "./auth";
import { record } from "./ledger";
import { fromSnapshot } from "./params";
import { summarise, type Summary } from "./verification";
import { checkTimestamp } from "./timestamp";
import { ownedWork, visibleWork } from "./works";
import type { AttributionSchema, RelationClaimSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

/**
 * Attribution is six separate relations (causal, epistemic, legal authorship, responsibility,
 * ownership, economic entitlement). Each is its own record with its own basis and its own
 * verification. Recording one never creates, implies or upgrades another: a causal contribution by an
 * instrument, an AI system or a cell line says nothing about who is an author, who answers for the
 * result, who owns it or who is owed a return (MSOI §6.1; Xenoscience §3C.1).
 */

export type ClaimView = "claimed" | "supported" | "contradicted" | "unresolved";

/** Pure: what a verification summary means for a single claim. */
export function claimStatus(s: Summary | null): ClaimView {
  if (!s) return "claimed";
  switch (s.state) {
    case "supported": return "supported";
    case "not_supported": return "contradicted";
    case "contested": case "inconclusive": case "single_verifier_only": return "unresolved";
    default: return "claimed";
  }
}

async function summariesFor(targetType: "attribution" | "relation_claim", ids: string[]) {
  if (!ids.length) return new Map<string, Summary>();
  const reqs = await q<{ id: string; target_id: string; params_snapshot: unknown }>(
    `select id, target_id, params_snapshot from rcs_verification_requests where target_type = $1 and target_id = any($2) order by created_at`, [targetType, ids]);
  const vs = reqs.length ? await q<{ request_id: string; outcome: string; independent: boolean; status: string; affiliation: string | null; verifier_id: string | null }>(
    `select v.request_id, v.outcome, v.independent, v.status, p.affiliation, v.verifier_id from rcs_verifications v left join rcs_profiles p on p.id = v.verifier_id where v.request_id = any($1)`,
    [reqs.map((r) => r.id)]) : [];
  const out = new Map<string, Summary>();
  // The latest request about a claim describes it; earlier ones stay in the verification history.
  for (const r of reqs) out.set(r.target_id, summarise(vs.filter((v) => v.request_id === r.id), fromSnapshot(r.params_snapshot)));
  return out;
}

export async function addAttribution(meId: string, userId: string, workId: string, a: In<typeof AttributionSchema>) {
  const work = await visibleWork(meId, workId);
  let holderProfile: string | null = null;
  if (a.holderHandle) {
    const p = await q1<{ id: string }>(`select id from rcs_profiles where handle = $1 and deleted_at is null`, [a.holderHandle]);
    if (!p) throw new ApiError(404, "holder_not_found");
    holderProfile = p.id;
  }
  if (a.holderEntityId && !(await q1(`select 1 from rcs_entities where id = $1`, [a.holderEntityId]))) throw new ApiError(404, "entity_not_found");
  // Owners record any holder; others only relations they themselves hold.
  if (work.owner_id !== meId && holderProfile !== meId) throw new ApiError(403, "claim_own_attribution_only");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_attributions (work_id, relation, holder_profile_id, holder_entity_id, holder_label, description, basis, rule_reference, msoi_interval, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [workId, a.relation, holderProfile, a.holderEntityId, a.holderLabel, a.description, a.basis, a.ruleReference, a.msoiInterval, meId],
    );
    await record(c, "attribution", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rcs.attribution.add", targetType: "rcs_attribution", targetId: rows[0].id, detail: { relation: a.relation } }, c);
    return rows[0];
  });
}

export async function withdrawAttribution(meId: string, userId: string, id: string) {
  const r = await q(`update rcs_attributions a set status = 'withdrawn' from rcs_works w
                      where a.id = $1 and w.id = a.work_id and (a.created_by = $2 or w.owner_id = $2) and a.status = 'claimed' returning a.id`, [id, meId]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.attribution.withdraw", targetType: "rcs_attribution", targetId: id });
}

export async function attributionsFor(meId: string, workId: string) {
  await visibleWork(meId, workId);
  const rows = await q<{ id: string; relation: string; holder_profile_id: string | null; holder_handle: string | null; holder_entity_id: string | null; entity_kind: string | null; entity_name: string | null; holder_label: string | null; description: string; basis: string; rule_reference: string | null; msoi_interval: string | null; status: string; created_at: string }>(
    `select a.id, a.relation, a.holder_profile_id, p.handle holder_handle, a.holder_entity_id, e.kind entity_kind, e.name entity_name, a.holder_label,
            a.description, a.basis, a.rule_reference, a.msoi_interval, a.status, a.created_at
       from rcs_attributions a left join rcs_profiles p on p.id = a.holder_profile_id left join rcs_entities e on e.id = a.holder_entity_id
      where a.work_id = $1 order by a.relation, a.created_at`, [workId]);
  const sums = await summariesFor("attribution", rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, verification: claimStatus(sums.get(r.id) ?? null), summary: sums.get(r.id) ?? null }));
}

// ---------- relation claims: similarity is not use ----------

export async function addRelationClaim(meId: string, userId: string, workId: string, r: In<typeof RelationClaimSchema>) {
  await visibleWork(meId, workId);
  await visibleWork(meId, r.toWorkId);
  if (workId === r.toWorkId) throw new ApiError(422, "same_work");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_relation_claims (from_work, to_work, aspect, basis, asserted_by) values ($1,$2,$3,$4,$5) returning id`,
      [workId, r.toWorkId, r.aspect, r.basis, meId]);
    await record(c, "relation_claim", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rcs.relation_claim.add", targetType: "rcs_work", targetId: workId, detail: { aspect: r.aspect } }, c);
    return rows[0];
  });
}

/** Every aspect between two works, each with its own verification status; aspects never inherit from each other. */
export async function relationClaimsFor(meId: string, workId: string) {
  await visibleWork(meId, workId);
  const rows = await q<{ id: string; from_work: string; to_work: string; aspect: string; basis: string; status: string; created_at: string; other_title: string; asserted_handle: string | null }>(
    `select rc.id, rc.from_work, rc.to_work, rc.aspect, rc.basis, rc.status, rc.created_at, w2.title other_title, p.handle asserted_handle
       from rcs_relation_claims rc join rcs_works w2 on w2.id = case when rc.from_work = $2 then rc.to_work else rc.from_work end
       left join rcs_profiles p on p.id = rc.asserted_by
      where (rc.from_work = $2 or rc.to_work = $2) and ${canSeeWork("w2", 1)} order by rc.created_at`, [meId, workId]);
  const sums = await summariesFor("relation_claim", rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, verification: claimStatus(sums.get(r.id) ?? null) }));
}

// ---------- evidence: time, holding, match, authorship are separate facts ----------

export type Facet = { facet: string; state: string; detail: string };

/**
 * Pure. Splits what an evidence record shows into six facts. An unverified independent timestamp is
 * never shown as verified, and nothing here establishes authorship.
 */
export function evidenceFacets(e: { sha256: string | null; recorded_at: string | Date; ts_authority: string | null; ts_value: string | Date | null; ts_checked: boolean; ts_check_status?: string | null; ts_check_detail?: { info?: { genTime?: string }; caSha256?: string } | null },
  versions: string[], possession: { matched: boolean; checked_at: string | Date }[], authorshipSupported: boolean): Facet[] {
  const held = possession.filter((p) => p.matched);
  return [
    { facet: "hash_registered", state: e.sha256 ? "recorded" : "none", detail: e.sha256 ? "A SHA-256 value was registered. The file itself was never sent to CSCS." : "No hash in this record." },
    { facet: "possession", state: held.length ? "shown_at_check" : "not_shown", detail: held.length ? `A member presented a file with a matching hash at ${new Date(held[held.length - 1].checked_at).toISOString()}. That shows holding at that time only.` : "Nobody has presented a matching file since registration." },
    { facet: "match_with_original", state: !e.sha256 ? "not_applicable" : versions.includes(e.sha256) ? "matches_registered_version" : "no_registered_version_matches", detail: "Compared with the work's registered versions only." },
    { facet: "registration_time", state: "server_time", detail: `Recorded by the CSCS server at ${new Date(e.recorded_at).toISOString()}.` },
    independentTimestamp(e),
    { facet: "authorship", state: authorshipSupported ? "separately_supported" : "not_established", detail: authorshipSupported ? "A separate legal-authorship attribution on this work is supported by independent verifiers." : "Holding a file, a hash and a time do not establish authorship." },
  ];
}

/**
 * Pure. The independent timestamp facet. "Verified" only after an operator checked the token's signature
 * against a CA certificate (scripts/verify-timestamp.mts). A token whose hash matches is shown as exactly
 * that: issued for this hash, signature not checked.
 */
function independentTimestamp(e: Parameters<typeof evidenceFacets>[0]): Facet {
  const st = e.ts_check_status ?? "not_checked";
  const claimed = e.ts_authority ? `Submitted as issued by ${e.ts_authority}${e.ts_value ? ` at ${new Date(e.ts_value).toISOString()}` : ""}.` : "A token was submitted.";
  if (!e.ts_authority && st === "not_checked") return { facet: "independent_timestamp", state: "none", detail: "No independent timestamp." };
  if (e.ts_checked && st === "signature_verified") return { facet: "independent_timestamp", state: "verified", detail: `${claimed} Signature checked by an operator against CA certificate ${e.ts_check_detail?.caSha256?.slice(0, 16) ?? "?"}….` };
  if (st === "imprint_matches") return { facet: "independent_timestamp", state: "token_matches_hash", detail: `${claimed} The token was issued for this hash${e.ts_check_detail?.info?.genTime ? ` at ${e.ts_check_detail.info.genTime}` : ""}. Its signature has not been verified.` };
  if (st === "imprint_mismatch") return { facet: "independent_timestamp", state: "token_hash_mismatch", detail: `${claimed} The token was issued for a different hash.` };
  if (st === "unparseable") return { facet: "independent_timestamp", state: "token_unreadable", detail: `${claimed} The token could not be read.` };
  if (st === "signature_failed") return { facet: "independent_timestamp", state: "signature_failed", detail: `${claimed} The signature check failed.` };
  return { facet: "independent_timestamp", state: "asserted_not_verified", detail: `${claimed} CSCS has not verified it.` };
}

export async function evidenceFacetsFor(meId: string, evidenceId: string) {
  const e = await q1<{ id: string; work_id: string; sha256: string | null; recorded_at: string; ts_authority: string | null; ts_value: string | null; ts_checked: boolean; ts_check_status: string; ts_check_detail: null }>(
    `select e.id, e.work_id, e.sha256, e.recorded_at, e.ts_authority, e.ts_value, e.ts_checked, e.ts_check_status, e.ts_check_detail from rcs_evidence e join rcs_works w on w.id = e.work_id
      where e.id = $2 and (e.owner_id = $1 or w.owner_id = $1 or (e.visibility in ('members','public') and ${canSeeWork("w", 1)}))`, [meId, evidenceId]);
  if (!e) throw new ApiError(404, "not_found");
  const versions = (await q<{ sha256: string }>(`select sha256 from rcs_work_versions where work_id = $1`, [e.work_id])).map((v) => v.sha256);
  const poss = e.sha256 ? await q<{ matched: boolean; checked_at: string }>(`select matched, checked_at from rcs_possession_checks where work_id = $1 and sha256 = $2 order by checked_at`, [e.work_id, e.sha256]) : [];
  const auth = (await attributionsFor(meId, e.work_id)).some((a) => a.relation === "legal_authorship" && a.status === "claimed" && a.verification === "supported");
  return evidenceFacets(e, versions, poss, auth);
}

/** Records that a member presented a file with this hash. Kept for the possession facet. */
export async function recordPossession(meId: string, workId: string, sha256: string, matched: boolean) {
  await q(`insert into rcs_possession_checks (work_id, profile_id, sha256, matched) values ($1,$2,$3,$4)`, [workId, meId, sha256, matched]);
}

export { ownedWork };

/** The evidence owner asks CSCS to compare the stored token's imprint with the evidence hash. */
export async function checkEvidenceTimestamp(meId: string, userId: string, evidenceId: string) {
  const e = await q1<{ id: string; sha256: string | null; ts_token: string | null; owner_id: string | null }>(`select id, sha256, ts_token, owner_id from rcs_evidence where id = $1`, [evidenceId]);
  if (!e || e.owner_id !== meId) throw new ApiError(404, "not_found");
  if (!e.ts_token) throw new ApiError(422, "no_timestamp_token");
  const r = checkTimestamp(e.sha256, e.ts_token);
  await q(`update rcs_evidence set ts_check_status = $2, ts_check_detail = $3, ts_checked_at = now() where id = $1 and ts_check_status not in ('signature_verified','signature_failed')`, [evidenceId, r.status, JSON.stringify(r)]);
  await audit({ actorId: userId, orgId: null, action: "rcs.evidence.timestamp_check", targetType: "rcs_evidence", targetId: evidenceId, detail: { status: r.status } });
  return r;
}
