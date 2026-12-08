import "server-only";
import { q, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { canSeeWork } from "./auth";
import { record } from "./ledger";

/** Everything the member created or is named in, as stored. */
export async function exportMine(meId: string) {
  const [profile, works, versions, contributions, evidence, aiUsage, requests, verifications, comments, votes, proposals, disputes,
    attributions, relationClaims, audits, auditItems, opportunities, participations, guarantees, pledges, rdtObservations, measurements, invitations,
    msoiAnnotations, msoiLinks, guarantorActivity, dependencies, consents, sessions] = await Promise.all([
    q(`select id, handle, display_name, affiliation, orcid, bio, created_at from rcs_profiles where id = $1`, [meId]),
    q(`select * from rcs_works where owner_id = $1 order by created_at`, [meId]),
    q(`select v.* from rcs_work_versions v join rcs_works w on w.id = v.work_id where w.owner_id = $1 order by v.registered_at`, [meId]),
    q(`select * from rcs_contributions where contributor_profile_id = $1 or claimed_by = $1 order by created_at`, [meId]),
    q(`select id, work_id, contribution_id, evidence_class, kind, description, sha256, reference, acquisition_path, ts_authority, ts_value, ts_checked, visibility, supersedes_id, withdrawn_at, withdrawn_reason, recorded_at from rcs_evidence where owner_id = $1 order by recorded_at`, [meId]),
    q(`select a.* from rcs_ai_usage a join rcs_works w on w.id = a.work_id where w.owner_id = $1`, [meId]),
    q(`select * from rcs_verification_requests where requested_by = $1 order by created_at`, [meId]),
    q(`select * from rcs_verifications where verifier_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_proposal_comments where author_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_votes where voter_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_proposals where proposer_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_credit_disputes where profile_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_attributions where holder_profile_id = $1 or created_by = $1 order by created_at`, [meId]),
    q(`select * from rcs_relation_claims where asserted_by = $1 order by created_at`, [meId]),
    q(`select * from rcs_audits where claimant_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_audit_items where author_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_opportunities where provider_id = $1 order by created_at`, [meId]),
    q(`select pa.*, coalesce((select json_agg(e order by e.at) from rcs_participation_events e where e.participation_id = pa.id), '[]') events from rcs_participations pa where pa.profile_id = $1 order by pa.created_at`, [meId]),
    q(`select * from rcs_guarantees where beneficiary_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_guarantee_pledges where guarantor_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_rdt_observations where subject_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_measurements where subject_type = 'profile' and subject_id = $1 order by computed_at`, [meId]),
    q(`select id, note, expires_at, used_at, revoked_at, created_at from rcs_invitations where inviter_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_msoi_annotations where annotator_id = $1 order by created_at`, [meId]),
    q(`select * from rcs_msoi_links where created_by = $1 order by created_at`, [meId]),
    q(`select * from rcs_guarantor_activity where guarantor_id = $1 order by period_start`, [meId]),
    q(`select * from rcs_dependencies where subject_id = $1 order by created_at`, [meId]),
    q(`select version, scopes, given_at, withdrawn_at from rcs_consents where profile_id = $1 order by given_at`, [meId]),
    q(`select s.created_at, s.last_seen_at, s.expires_at, s.user_agent from sessions s join rcs_profiles p on p.user_id = s.user_id where p.id = $1 order by s.created_at`, [meId]),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    notice: "Export of your CSCS Research Credit Sharing records. Records you made public may already have been copied by others; deleting your account cannot recall those copies.",
    profile: profile[0] ?? null, works, versions, contributions, evidence, aiUsage, requests, verifications, comments, votes, proposals, disputes,
    attributions, relationClaims, audits, auditItems, opportunities, participations, guarantees, pledges, rdtObservations, measurements, invitations,
    msoiAnnotations, msoiLinks, guarantorActivity, dependencies, consents, sessions,
  };
}

const CSV_COLS = ["record_type", "id", "work_id", "title_or_description", "kind", "visibility", "sha256", "reference", "status", "recorded_at"] as const;

function cell(v: unknown): string {
  let s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  // Neutralise spreadsheet formulas.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(x: Awaited<ReturnType<typeof exportMine>>): string {
  const rows: Record<string, unknown>[] = [
    ...x.works.map((w) => ({ record_type: "work", id: w.id, work_id: w.id, title_or_description: w.title, kind: w.kind, visibility: w.visibility, status: w.withdrawn_at ? "withdrawn" : "", recorded_at: w.created_at })),
    ...x.versions.map((v) => ({ record_type: "version", id: v.id, work_id: v.work_id, title_or_description: v.file_name, sha256: v.sha256, recorded_at: v.registered_at })),
    ...x.evidence.map((e) => ({ record_type: "evidence", id: e.id, work_id: e.work_id, title_or_description: e.description, kind: `${e.evidence_class}/${e.kind}`, visibility: e.visibility, sha256: e.sha256, reference: e.reference, status: e.withdrawn_at ? "withdrawn" : "", recorded_at: e.recorded_at })),
    ...x.contributions.map((c) => ({ record_type: "contribution", id: c.id, work_id: c.work_id, title_or_description: c.description, kind: c.ctype, status: c.status, recorded_at: c.created_at })),
    ...x.verifications.map((v) => ({ record_type: "verification", id: v.id, title_or_description: v.method, kind: v.outcome, status: v.status, recorded_at: v.created_at })),
  ];
  return [CSV_COLS.join(","), ...rows.map((r) => CSV_COLS.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
}

/**
 * Deletes the account and personal data. Works and evidence the member owns are deleted; the ledger
 * keeps only an "erased" marker so the chain stays verifiable. Records that form part of other people's
 * history (votes, verifications of others' work, comments) are kept under an anonymised profile, with
 * comment text removed. Public records already copied elsewhere cannot be recalled.
 */
export async function deleteAccount(meId: string, userId: string) {
  return tx(async (c) => {
    const ev = await c.query<{ id: string }>(`select e.id from rcs_evidence e where e.owner_id = $1 or e.work_id in (select id from rcs_works where owner_id = $1)`, [meId]);
    const vers = await c.query<{ id: string }>(`select v.id::text id from rcs_work_versions v join rcs_works w on w.id = v.work_id where w.owner_id = $1`, [meId]);
    const verifs = await c.query<{ id: string }>(`select v.id from rcs_verifications v join rcs_verification_requests vr on vr.id = v.request_id join rcs_works w on w.id = vr.work_id where w.owner_id = $1`, [meId]);
    // Phase 2 records. Collected first so that the ledger can mark each one erased afterwards.
    const ids = async (sql: string) => (await c.query<{ id: string }>(sql, [meId])).rows.map((r) => r.id);
    const attrs = await ids(`select id from rcs_attributions where holder_profile_id = $1 or work_id in (select id from rcs_works where owner_id = $1)`);
    const claims = await ids(`select id from rcs_relation_claims where asserted_by = $1 or from_work in (select id from rcs_works where owner_id = $1) or to_work in (select id from rcs_works where owner_id = $1)`);
    const erasedItems = await ids(`select id from rcs_audit_items where audit_id in (select id from rcs_audits where claimant_id = $1)`);
    const myItems = await ids(`select id from rcs_audit_items where author_id = $1 and audit_id not in (select id from rcs_audits where claimant_id = $1)`);
    const pledges = await ids(`select id from rcs_guarantee_pledges where guarantee_id in (select id from rcs_guarantees where beneficiary_id = $1)`);
    const parts = await ids(`select id from rcs_participations where profile_id = $1`);
    const rdt = await ids(`select id from rcs_rdt_observations where subject_id = $1`);
    const email = (await c.query<{ email: string }>(`select email from users where id = $1`, [userId])).rows[0]?.email ?? null;
    await c.query(`set local rcs.allow_erasure = 'on'`);
    // Phase 2.1: MSOI annotations the member made, and any annotation of a record that is being deleted with the account.
    await c.query(`delete from rcs_msoi_annotations where annotator_id = $1
                      or (source_kind = 'work' and source_id in (select id from rcs_works where owner_id = $1))
                      or (source_kind = 'evidence' and source_id = any($2::uuid[]))
                      or (source_kind = 'attribution' and source_id = any($3::uuid[]))
                      or (source_kind = 'relation_claim' and source_id = any($4::uuid[]))`, [meId, ev.rows.map((r) => r.id), attrs, claims]);
    await c.query(`delete from rcs_msoi_views where profile_id = $1`, [meId]);
    await c.query(`update rcs_msoi_links set created_by = null where created_by = $1`, [meId]);
    await c.query(`delete from rcs_guarantor_activity where guarantor_id = $1`, [meId]);
    await c.query(`delete from rcs_dependencies where subject_id = $1`, [meId]);
    await c.query(`delete from rcs_consents where profile_id = $1`, [meId]);
    if (email) await c.query(`delete from rcs_outbox where to_address = $1`, [email]);
    // Audits the member opened are removed with their record. Entries they made in others' audits keep their place in
    // that record (others answered them) but lose their text.
    await c.query(`delete from rcs_audits where claimant_id = $1`, [meId]);
    await c.query(`update rcs_audit_items set body = '[removed at the author''s request]' where author_id = $1`, [meId]);
    await c.query(`delete from rcs_attributions where holder_profile_id = $1`, [meId]);
    await c.query(`delete from rcs_relation_claims where asserted_by = $1`, [meId]);
    await c.query(`delete from rcs_guarantees where beneficiary_id = $1`, [meId]);
    // Pledges given to others stay: an issued guarantee continues on its terms after a guarantor leaves.
    await c.query(`delete from rcs_participations where profile_id = $1`, [meId]);
    await c.query(`delete from rcs_rdt_observations where subject_id = $1`, [meId]);
    await c.query(`delete from rcs_measurements where subject_type = 'profile' and subject_id = $1`, [meId]);
    await c.query(`update rcs_possession_checks set profile_id = null where profile_id = $1`, [meId]);
    await c.query(`delete from rcs_evidence where owner_id = $1`, [meId]);
    await c.query(`delete from rcs_works where owner_id = $1`, [meId]);
    for (const r of ev.rows) await record(c, "evidence", r.id);
    for (const r of vers.rows) await record(c, "version", r.id);
    for (const r of verifs.rows) await record(c, "verification", r.id);
    for (const id of attrs) await record(c, "attribution", id);
    for (const id of claims) await record(c, "relation_claim", id);
    for (const id of [...erasedItems, ...myItems]) await record(c, "audit_item", id);
    for (const id of pledges) await record(c, "pledge", id);
    for (const id of parts) await record(c, "participation", id);
    for (const id of rdt) await record(c, "rdt_observation", id);
    await c.query(`update rcs_proposal_comments set body = '[removed at the author''s request]' where author_id = $1`, [meId]);
    await c.query(`update rcs_profiles set handle = null, display_name = 'Deleted member', affiliation = null, orcid = null, bio = null, deleted_at = now() where id = $1`, [meId]);
    await c.query(`delete from sessions where user_id = $1`, [userId]);
    await c.query(`delete from users where id = $1`, [userId]);
    await audit({ actorId: null, orgId: null, action: "rcs.account.delete", targetType: "rcs_profile", targetId: meId, detail: { evidenceErased: ev.rowCount, versionsErased: vers.rowCount } }, c);
    return { evidenceErased: ev.rowCount, versionsErased: vers.rowCount };
  });
}

/** Nodes and edges visible to this member. Contribution types and AI usage are separate edge kinds. */
export async function graph(meId: string) {
  const works = await q<{ id: string; title: string; kind: string; owner_id: string }>(`select w.id, w.title, w.kind, w.owner_id from rcs_works w where ${canSeeWork("w", 1)} order by w.created_at limit 300`, [meId]);
  const ids = works.map((w) => w.id);
  if (!ids.length) return { nodes: [], edges: [] };
  const [contribs, ai, rels, owners] = await Promise.all([
    q<{ id: string; work_id: string; ctype: string; status: string; profile_id: string | null; handle: string | null; name: string | null; entity_id: string | null; entity_kind: string | null; entity_name: string | null; label: string | null }>(
      `select c.id, c.work_id, c.ctype, c.status, c.contributor_profile_id profile_id, p.handle, p.display_name name, c.contributor_entity_id entity_id, e.kind entity_kind, e.name entity_name, c.contributor_label label
         from rcs_contributions c left join rcs_profiles p on p.id = c.contributor_profile_id left join rcs_entities e on e.id = c.contributor_entity_id
        where c.work_id = any($1) and c.status <> 'withdrawn'`, [ids]),
    q<{ id: string; work_id: string; extent: string; entity_id: string; name: string }>(`select a.id, a.work_id, a.extent, a.entity_id, e.name from rcs_ai_usage a join rcs_entities e on e.id = a.entity_id where a.work_id = any($1)`, [ids]),
    q<{ id: string; from_work: string; to_work: string; relation: string }>(`select id::text, from_work, to_work, relation from rcs_work_relations where from_work = any($1) and to_work = any($1)`, [ids]),
    q<{ id: string; handle: string | null; display_name: string }>(`select id, handle, display_name from rcs_profiles where id = any($1)`, [[...new Set(works.map((w) => w.owner_id))]]),
  ]);
  const nodes = new Map<string, { id: string; type: string; label: string; sub?: string }>();
  for (const w of works) nodes.set(`w:${w.id}`, { id: `w:${w.id}`, type: "work", label: w.title, sub: w.kind });
  for (const o of owners) nodes.set(`p:${o.id}`, { id: `p:${o.id}`, type: "researcher", label: o.display_name, sub: o.handle ?? undefined });
  const edges: { from: string; to: string; kind: string; label: string; status?: string }[] = works.map((w) => ({ from: `p:${w.owner_id}`, to: `w:${w.id}`, kind: "owner", label: "registered" }));
  for (const c of contribs) {
    const node = c.profile_id ? { id: `p:${c.profile_id}`, type: "researcher", label: c.name ?? "member", sub: c.handle ?? undefined }
      : c.entity_id ? { id: `e:${c.entity_id}`, type: c.entity_kind!, label: c.entity_name! }
      : { id: `x:${c.id}`, type: "external_person", label: c.label ?? "unnamed" };
    if (!nodes.has(node.id)) nodes.set(node.id, node);
    edges.push({ from: node.id, to: `w:${c.work_id}`, kind: "contribution", label: c.ctype, status: c.status });
  }
  for (const a of ai) {
    if (!nodes.has(`e:${a.entity_id}`)) nodes.set(`e:${a.entity_id}`, { id: `e:${a.entity_id}`, type: "ai_system", label: a.name });
    edges.push({ from: `e:${a.entity_id}`, to: `w:${a.work_id}`, kind: "ai_usage", label: a.extent });
  }
  for (const r of rels) edges.push({ from: `w:${r.from_work}`, to: `w:${r.to_work}`, kind: "relation", label: r.relation });
  return { nodes: [...nodes.values()], edges };
}
