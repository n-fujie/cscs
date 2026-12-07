import "server-only";
import type { PoolClient, QueryResultRow } from "pg";
import { q, q1 } from "@/lib/db";
import { PHASE2_DEFAULTS } from "./constants";
import { effectiveFrom, type Params, type RuleRow } from "./params";

type Db = { query: PoolClient["query"] } | null;

async function rows<T extends QueryResultRow>(c: Db, sql: string, p: unknown[]): Promise<T[]> {
  if (c) return (await c.query(sql, p)).rows as T[];
  return q<T>(sql, p);
}

/** The parameter values in force now, and the rule version each came from. */
export async function currentParams(c: Db = null): Promise<{ values: Params; sources: Record<string, string> }> {
  const rs = await rows<RuleRow>(c, `select code, status, params, effective_from, expires_at from rcs_rule_versions where status in ('active','trial')`, []);
  return effectiveFrom(rs);
}

/** Affiliations that say "no institution" are not shared affiliations. */
export function sameAffiliation(a: string | null, b: string | null): boolean {
  const norm = (s: string | null) => (s ?? "").trim().toLowerCase();
  const x = norm(a), y = norm(b);
  if (!x || !y || /^(independent|none|unaffiliated|n\/a|-)$/.test(x)) return false;
  return x === y;
}

export type LinkIssue = "shared_affiliation" | "invite_link" | "coauthor" | "guarantee_link" | "verification_cycle";

/**
 * Relationship signals between two members that make one's check of, or guarantee for, the other not
 * independent. These are heuristics: they catch obvious links and visible rings, not coordinated
 * accounts that never interact on the record.
 */
export async function linkIssues(a: string, b: string, c: Db = null): Promise<LinkIssue[]> {
  const out: LinkIssue[] = [];
  const profs = await rows<{ id: string; affiliation: string | null; invited_by: string | null; created_at: Date }>(
    c, `select id, affiliation, invited_by, created_at from rcs_profiles where id = any($1)`, [[a, b]],
  );
  const pa = profs.find((p) => p.id === a), pb = profs.find((p) => p.id === b);
  if (!pa || !pb || a === b) return out;
  if (sameAffiliation(pa.affiliation, pb.affiliation)) out.push("shared_affiliation");
  const windowMs = PHASE2_DEFAULTS.inviteLinkDays * 86_400_000;
  const invited = (x: typeof pa, y: typeof pa) => x.invited_by === y.id && Date.now() - new Date(x.created_at).getTime() < windowMs;
  if (invited(pa, pb) || invited(pb, pa)) out.push("invite_link");
  const co = await rows<{ x: number }>(c,
    `select 1 x from rcs_contributions ca join rcs_works w on w.id = ca.work_id
      where ca.status = 'confirmed' and ca.created_at > now() - ($3 || ' days')::interval
        and ((ca.contributor_profile_id = $1 and (w.owner_id = $2 or exists (select 1 from rcs_contributions cb where cb.work_id = w.id and cb.contributor_profile_id = $2 and cb.status = 'confirmed')))
          or (ca.contributor_profile_id = $2 and w.owner_id = $1))
      limit 1`, [a, b, String(PHASE2_DEFAULTS.coauthorWindowDays)]);
  if (co.length) out.push("coauthor");
  const g = await rows<{ x: number }>(c,
    `select 1 x from rcs_guarantee_pledges pl join rcs_guarantees g on g.id = pl.guarantee_id
      where pl.status <> 'withdrawn' and g.status = 'open' and ((pl.guarantor_id = $1 and g.beneficiary_id = $2) or (pl.guarantor_id = $2 and g.beneficiary_id = $1)) limit 1`, [a, b]);
  if (g.length) out.push("guarantee_link");
  return out;
}

/**
 * Three-member verification ring: owner checked X, X checked the verifier, and now the verifier
 * checks the owner. Pairs are already caught as "reciprocal".
 */
export async function verificationCycle(verifier: string, owner: string, windowDays: number): Promise<boolean> {
  const r = await q1(
    `with edges as (
       select v.verifier_id src, w.owner_id dst from rcs_verifications v
         join rcs_verification_requests vr on vr.id = v.request_id join rcs_works w on w.id = vr.work_id
        where v.status in ('active','corrected') and v.created_at > now() - ($3 || ' days')::interval and v.verifier_id is not null)
     select 1 from edges e1 join edges e2 on e2.src = e1.dst
      where e1.src = $2 and e2.dst = $1 and e1.dst not in ($1, $2) limit 1`, [verifier, owner, String(windowDays)]);
  return !!r;
}

/** Same ring test for guarantees: beneficiary guarantees X, X guarantees the guarantor, guarantor now guarantees beneficiary. */
export async function guaranteeCycle(guarantor: string, beneficiary: string, c: Db = null): Promise<{ reciprocal: boolean; cycle: boolean }> {
  const edges = `select pl.guarantor_id src, g.beneficiary_id dst from rcs_guarantee_pledges pl join rcs_guarantees g on g.id = pl.guarantee_id where pl.status <> 'withdrawn' and g.status = 'open'`;
  const rec = await rows(c, `with e as (${edges}) select 1 from e where src = $1 and dst = $2 limit 1`, [beneficiary, guarantor]);
  const cyc = await rows(c, `with e as (${edges}) select 1 from e e1 join e e2 on e2.src = e1.dst where e1.src = $1 and e2.dst = $2 and e1.dst not in ($1,$2) limit 1`, [beneficiary, guarantor]);
  return { reciprocal: rec.length > 0, cycle: cyc.length > 0 };
}
