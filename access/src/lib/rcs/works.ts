import "server-only";
import { randomBytes } from "node:crypto";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { hashPassword } from "@/lib/auth/password";
import { canSeeEvidence, canSeeWork } from "./auth";
import { record } from "./ledger";
import { claimInvitation, issueEmailVerification } from "./security";
import type { AiUsageSchema, ContributionActionSchema, ContributionSchema, EntitySchema, EvidenceSchema, ProfileUpdateSchema, RelationSchema, SignupSchema, VersionSchema, WorkSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

// ---------- accounts ----------

export async function signup(s: In<typeof SignupSchema>, mode: "invite" | "open" = "invite") {
  const hash = await hashPassword(s.password);
  return tx(async (c) => {
    // Invitation-only by default: the code is claimed in the same transaction as the account.
    const inv = mode === "invite" ? await claimInvitation(c, s.inviteCode) : null;
    const u = await c.query<{ id: string }>(`insert into users (email, password_hash, display_name, role) values ($1,$2,$3,'rcs_member') returning id`, [s.email, hash, s.displayName]);
    const p = await c.query<{ id: string }>(`insert into rcs_profiles (user_id, handle, display_name, affiliation, invited_by) values ($1,$2,$3,$4,$5) returning id`, [u.rows[0].id, s.handle, s.displayName, s.affiliation, inv?.inviter ?? null]);
    if (inv) await c.query(`update rcs_invitations set used_by = $2, used_at = now() where id = $1`, [inv.id, p.rows[0].id]);
    // Closed beta: the address is confirmed with a code placed in the local outbox (no mail provider is connected).
    await issueEmailVerification(c, u.rows[0].id, s.email);
    await audit({ actorId: u.rows[0].id, orgId: null, action: "rcs.signup", targetType: "rcs_profile", targetId: p.rows[0].id }, c);
    return { profileId: p.rows[0].id };
  });
}

export async function updateProfile(meId: string, userId: string, p: In<typeof ProfileUpdateSchema>) {
  await q(`update rcs_profiles set display_name = $2, affiliation = $3, orcid = $4, bio = $5 where id = $1`, [meId, p.displayName, p.affiliation, p.orcid, p.bio]);
  await audit({ actorId: userId, orgId: null, action: "rcs.profile.update", targetType: "rcs_profile", targetId: meId });
}

export async function profileByHandle(handle: string) {
  return q1<{ id: string; handle: string; display_name: string; affiliation: string | null; orcid: string | null; bio: string | null; data_kind: string; created_at: string }>(
    `select id, handle, display_name, affiliation, orcid, bio, data_kind, created_at from rcs_profiles where handle = $1 and deleted_at is null`, [handle],
  );
}

// ---------- works ----------

export type WorkRow = {
  id: string; owner_id: string; owner_handle: string | null; owner_name: string; kind: string; title: string; summary: string | null;
  visibility: string; license: string | null; external_url: string | null; doi: string | null; ai_training: string; data_kind: string;
  withdrawn_at: string | null; created_at: string; versions: number;
};

const WORK_COLS = `w.id, w.owner_id, p.handle owner_handle, p.display_name owner_name, w.kind, w.title, w.summary, w.visibility, w.license, w.external_url, w.doi,
  w.ai_training, w.data_kind, w.withdrawn_at, w.created_at, (select count(*)::int from rcs_work_versions v where v.work_id = w.id) versions`;

export async function listWorks(meId: string, opts: { mine?: boolean; ownerId?: string } = {}): Promise<WorkRow[]> {
  const where = [canSeeWork("w", 1)];
  const params: unknown[] = [meId];
  if (opts.mine) where.push(`(w.owner_id = $1 or exists (select 1 from rcs_contributions mc where mc.work_id = w.id and mc.contributor_profile_id = $1))`);
  if (opts.ownerId) { params.push(opts.ownerId); where.push(`w.owner_id = $${params.length}`); }
  return q<WorkRow>(`select ${WORK_COLS} from rcs_works w join rcs_profiles p on p.id = w.owner_id where ${where.join(" and ")} order by w.created_at desc limit 500`, params);
}

export async function listPublicWorks() {
  return q(`select w.id, w.kind, w.title, w.summary, w.license, w.external_url, w.doi, w.ai_training, w.data_kind, w.created_at, p.handle owner_handle, p.display_name owner_name,
              coalesce((select json_agg(json_build_object('sha256', v.sha256, 'registered_at', v.registered_at) order by v.registered_at) from rcs_work_versions v where v.work_id = w.id), '[]') versions
              from rcs_works w join rcs_profiles p on p.id = w.owner_id where w.visibility = 'public' and w.withdrawn_at is null order by w.created_at desc limit 500`);
}

export async function visibleWork(meId: string, workId: string): Promise<WorkRow> {
  const w = await q1<WorkRow>(`select ${WORK_COLS} from rcs_works w join rcs_profiles p on p.id = w.owner_id where w.id = $2 and ${canSeeWork("w", 1)}`, [meId, workId]);
  // Same answer for "does not exist" and "not yours to see", so private works cannot be probed.
  if (!w) throw new ApiError(404, "not_found");
  return w;
}

export async function ownedWork(meId: string, workId: string) {
  const w = await visibleWork(meId, workId);
  if (w.owner_id !== meId) throw new ApiError(403, "owner_only");
  return w;
}

export async function createWork(meId: string, userId: string, w: In<typeof WorkSchema>) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_works (owner_id, kind, title, summary, visibility, license, external_url, doi, ai_training) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [meId, w.kind, w.title, w.summary, w.visibility, w.license, w.externalUrl, w.doi, w.aiTraining],
    );
    const id = rows[0].id;
    if (w.version) await insertVersion(c, id, meId, w.version);
    await audit({ actorId: userId, orgId: null, action: "rcs.work.create", targetType: "rcs_work", targetId: id }, c);
    return { id };
  });
}

async function insertVersion(c: import("pg").PoolClient, workId: string, meId: string, v: In<typeof VersionSchema>) {
  const r = await c.query<{ id: string }>(
    `insert into rcs_work_versions (work_id, sha256, byte_size, file_name, note, registered_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [workId, v.sha256, v.byteSize, v.fileName, v.note, meId],
  );
  await record(c, "version", String(r.rows[0].id));
  return r.rows[0];
}

export async function addVersion(meId: string, userId: string, workId: string, v: In<typeof VersionSchema>) {
  await ownedWork(meId, workId);
  return tx(async (c) => {
    const out = await insertVersion(c, workId, meId, v);
    await audit({ actorId: userId, orgId: null, action: "rcs.version.add", targetType: "rcs_work", targetId: workId }, c);
    return out;
  });
}

export async function updateWorkVisibility(meId: string, userId: string, workId: string, visibility: string, withdraw: boolean) {
  await ownedWork(meId, workId);
  await q(`update rcs_works set visibility = $2, withdrawn_at = case when $3 then coalesce(withdrawn_at, now()) else null end, updated_at = now() where id = $1`, [workId, visibility, withdraw]);
  await audit({ actorId: userId, orgId: null, action: "rcs.work.visibility", targetType: "rcs_work", targetId: workId, detail: { visibility, withdraw } });
}

/** Compares a locally computed hash with the registered versions of one work. */
export async function checkHash(meId: string, workId: string, sha256: string) {
  await visibleWork(meId, workId);
  const versions = await q<{ id: string; sha256: string; registered_at: string; file_name: string | null }>(
    `select id, sha256, registered_at, file_name from rcs_work_versions where work_id = $1 order by registered_at`, [workId],
  );
  const match = versions.find((v) => v.sha256 === sha256) ?? null;
  return {
    match: !!match,
    matchedVersion: match,
    registeredVersions: versions.length,
    meaning: match
      ? "This file is byte-for-byte identical to a version registered at the time shown (server time). That alone does not establish authorship or priority."
      : "No registered version of this work has this hash. The file differs from every registered version, or was never registered.",
  };
}

export async function workDetail(meId: string, workId: string) {
  const work = await visibleWork(meId, workId);
  const [versions, contributions, aiUsage, relations, evidence, requests] = await Promise.all([
    q(`select id, sha256, byte_size, file_name, note, registered_at from rcs_work_versions where work_id = $1 order by registered_at`, [workId]),
    q(`select c.id, c.ctype, c.description, c.status, c.dispute_reason, c.created_at, c.confirmed_at, c.claimed_by,
              c.contributor_profile_id, p.handle contributor_handle, p.display_name contributor_name, p.deleted_at is not null contributor_deleted,
              c.contributor_entity_id, e.kind entity_kind, e.name entity_name, c.contributor_label
         from rcs_contributions c left join rcs_profiles p on p.id = c.contributor_profile_id left join rcs_entities e on e.id = c.contributor_entity_id
        where c.work_id = $1 order by c.created_at`, [workId]),
    q(`select a.id, a.purpose, a.extent, a.created_at, e.name system_name from rcs_ai_usage a join rcs_entities e on e.id = a.entity_id where a.work_id = $1 order by a.created_at`, [workId]),
    q(`select r.id, r.relation, r.note, r.from_work, r.to_work, case when r.from_work = $2 then 'out' else 'in' end direction,
              w2.title other_title, w2.id other_id
         from rcs_work_relations r join rcs_works w2 on w2.id = case when r.from_work = $2 then r.to_work else r.from_work end
        where (r.from_work = $2 or r.to_work = $2) and ${canSeeWork("w2", 1)} order by r.created_at`, [meId, workId]),
    q(`select e.id, e.evidence_class, e.kind, e.description, e.sha256, e.reference, e.acquisition_path, e.ts_authority, e.ts_value, e.ts_checked,
              e.visibility, e.supersedes_id, e.withdrawn_at, e.withdrawn_reason, e.recorded_at, e.contribution_id, e.owner_id, p.handle owner_handle
         from rcs_evidence e join rcs_works w on w.id = e.work_id left join rcs_profiles p on p.id = e.owner_id
        where e.work_id = $2 and ${canSeeEvidence("e", "w", 1)} order by e.recorded_at`, [meId, workId]),
    q(`select id, target_type, target_id, kind, question, status, owner_response, owner_responded_at, created_at from rcs_verification_requests where work_id = $1 order by created_at desc`, [workId]),
  ]);
  return { work, versions, contributions, aiUsage, relations, evidence, requests };
}

// ---------- contributions ----------

export async function addContribution(meId: string, userId: string, workId: string, cIn: In<typeof ContributionSchema>) {
  const work = await visibleWork(meId, workId);
  let profileId: string | null = null;
  if (cIn.contributorHandle) {
    const p = await q1<{ id: string }>(`select id from rcs_profiles where handle = $1 and deleted_at is null`, [cIn.contributorHandle]);
    if (!p) throw new ApiError(404, "contributor_not_found");
    profileId = p.id;
  }
  if (cIn.contributorEntityId) {
    const e = await q1<{ kind: string }>(`select kind from rcs_entities where id = $1`, [cIn.contributorEntityId]);
    if (!e) throw new ApiError(404, "entity_not_found");
    // AI systems are recorded as AI usage, never as a human-equivalent contributor.
    if (e.kind === "ai_system") throw new ApiError(422, "ai_is_usage_not_contribution");
  }
  if (!profileId && !cIn.contributorEntityId && !cIn.contributorLabel) profileId = meId;
  // Non-owners may only claim their own contribution; owners may record anyone's.
  if (work.owner_id !== meId && profileId !== meId) throw new ApiError(403, "claim_own_contribution_only");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_contributions (work_id, contributor_profile_id, contributor_entity_id, contributor_label, ctype, description, claimed_by)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [workId, profileId, cIn.contributorEntityId, cIn.contributorLabel, cIn.ctype, cIn.description, meId],
    );
    await audit({ actorId: userId, orgId: null, action: "rcs.contribution.add", targetType: "rcs_contribution", targetId: rows[0].id }, c);
    return rows[0];
  });
}

/**
 * Confirmation needs a second party: the named contributor confirms what the owner recorded,
 * or the owner confirms what a contributor claimed. Nobody confirms their own claim.
 */
export async function actOnContribution(meId: string, userId: string, id: string, a: In<typeof ContributionActionSchema>) {
  const c = await q1<{ id: string; work_id: string; owner_id: string; contributor_profile_id: string | null; claimed_by: string | null; status: string }>(
    `select c.id, c.work_id, w.owner_id, c.contributor_profile_id, c.claimed_by, c.status from rcs_contributions c join rcs_works w on w.id = c.work_id where c.id = $1`, [id],
  );
  if (!c) throw new ApiError(404, "not_found");
  await visibleWork(meId, c.work_id);
  const party = meId === c.owner_id || meId === c.contributor_profile_id;
  if (!party) throw new ApiError(403, "parties_only");
  if (a.action === "confirm") {
    if (c.claimed_by === meId) throw new ApiError(422, "self_confirmation");
    if (c.status !== "claimed" && c.status !== "disputed") throw new ApiError(409, "bad_state");
    await q(`update rcs_contributions set status = 'confirmed', confirmed_by = $2, confirmed_at = now(), dispute_reason = null where id = $1`, [id, meId]);
  } else if (a.action === "dispute") {
    if (!a.reason) throw new ApiError(400, "reason_required");
    await q(`update rcs_contributions set status = 'disputed', dispute_reason = $2 where id = $1`, [id, a.reason]);
  } else {
    if (c.claimed_by !== meId && c.contributor_profile_id !== meId) throw new ApiError(403, "claimant_only");
    await q(`update rcs_contributions set status = 'withdrawn' where id = $1`, [id]);
  }
  await audit({ actorId: userId, orgId: null, action: `rcs.contribution.${a.action}`, targetType: "rcs_contribution", targetId: id });
}

// ---------- entities, AI usage, relations ----------

export async function listEntities() {
  return q<{ id: string; kind: string; name: string; description: string | null }>(`select id, kind, name, description from rcs_entities order by kind, name`);
}

export async function createEntity(meId: string, userId: string, e: In<typeof EntitySchema>) {
  const { 0: row } = await q<{ id: string }>(`insert into rcs_entities (kind, name, description, created_by) values ($1,$2,$3,$4) returning id`, [e.kind, e.name, e.description, meId]);
  await audit({ actorId: userId, orgId: null, action: "rcs.entity.create", targetType: "rcs_entity", targetId: row.id });
  return row;
}

export async function addAiUsage(meId: string, userId: string, workId: string, a: In<typeof AiUsageSchema>) {
  await ownedWork(meId, workId);
  const e = await q1<{ kind: string }>(`select kind from rcs_entities where id = $1`, [a.entityId]);
  if (!e || e.kind !== "ai_system") throw new ApiError(422, "not_an_ai_system");
  const { 0: row } = await q<{ id: string }>(`insert into rcs_ai_usage (work_id, entity_id, purpose, extent, recorded_by) values ($1,$2,$3,$4,$5) returning id`, [workId, a.entityId, a.purpose, a.extent, meId]);
  await audit({ actorId: userId, orgId: null, action: "rcs.ai_usage.add", targetType: "rcs_work", targetId: workId });
  return row;
}

export async function addRelation(meId: string, userId: string, workId: string, r: In<typeof RelationSchema>) {
  await ownedWork(meId, workId);
  await visibleWork(meId, r.toWorkId);
  if (r.relation === "independent_discovery") {
    // Symmetric: stored once, in a fixed order, so A~B and B~A are the same record.
    const [a, b] = [workId, r.toWorkId].sort();
    await q(`insert into rcs_work_relations (from_work, to_work, relation, note, created_by) values ($1,$2,$3,$4,$5)`, [a, b, r.relation, r.note, meId]);
  } else {
    await q(`insert into rcs_work_relations (from_work, to_work, relation, note, created_by) values ($1,$2,$3,$4,$5)`, [workId, r.toWorkId, r.relation, r.note, meId]);
  }
  await audit({ actorId: userId, orgId: null, action: "rcs.relation.add", targetType: "rcs_work", targetId: workId, detail: { relation: r.relation } });
}

// ---------- evidence ----------

export async function addEvidence(meId: string, userId: string, workId: string, e: In<typeof EvidenceSchema>) {
  await visibleWork(meId, workId);
  if (e.contributionId) {
    const ok = await q1(`select 1 from rcs_contributions where id = $1 and work_id = $2`, [e.contributionId, workId]);
    if (!ok) throw new ApiError(404, "contribution_not_found");
  }
  if (e.supersedesId) {
    const prev = await q1<{ owner_id: string }>(`select owner_id from rcs_evidence where id = $1 and work_id = $2`, [e.supersedesId, workId]);
    if (!prev || prev.owner_id !== meId) throw new ApiError(403, "supersede_own_evidence_only");
  }
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_evidence (work_id, contribution_id, owner_id, evidence_class, kind, description, sha256, reference, acquisition_path, ts_authority, ts_value, ts_token, visibility, supersedes_id, salt)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
      [workId, e.contributionId, meId, e.evidenceClass, e.kind, e.description, e.sha256, e.reference, e.acquisitionPath, e.tsAuthority, e.tsValue, e.tsToken, e.visibility, e.supersedesId, randomBytes(16).toString("hex")],
    );
    await record(c, "evidence", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "rcs.evidence.add", targetType: "rcs_evidence", targetId: rows[0].id }, c);
    return rows[0];
  });
}

export async function withdrawEvidence(meId: string, userId: string, id: string, reason: string) {
  const r = await q(`update rcs_evidence set withdrawn_at = now(), withdrawn_reason = $3 where id = $1 and owner_id = $2 and withdrawn_at is null returning id`, [id, meId, reason]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.evidence.withdraw", targetType: "rcs_evidence", targetId: id });
}

export async function myEvidence(meId: string) {
  return q(`select e.id, e.work_id, w.title work_title, e.evidence_class, e.kind, e.description, e.sha256, e.reference, e.visibility, e.ts_authority, e.ts_value, e.ts_checked,
                   e.withdrawn_at, e.recorded_at from rcs_evidence e join rcs_works w on w.id = e.work_id where e.owner_id = $1 order by e.recorded_at desc`, [meId]);
}
