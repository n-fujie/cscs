import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import type { PoolClient } from "pg";
import { q, q1 } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { PHASE2_DEFAULTS } from "./constants";

// ---------- registration mode ----------

/** RCS_SIGNUP: "invite" (default), "open" (local development only) or "closed". */
export function signupMode(): "invite" | "open" | "closed" {
  const m = process.env.RCS_SIGNUP;
  if (m === "open" && process.env.NODE_ENV !== "production") return "open";
  if (m === "closed") return "closed";
  return "invite";
}

const hashCode = (code: string) => createHash("sha256").update(`rcs-invite:${code}`).digest("hex");

/**
 * A member issues an invitation code (shown once; stored hashed). Limits: account age, and a few per
 * 30 days, so one person cannot mint a crowd of accounts. Who invited whom is kept: invitation links
 * make later verifications and guarantees between the two "not independent" for a year.
 */
export async function createInvitation(meId: string, userId: string, note: string | null) {
  const me = await q1<{ d: number }>(`select extract(epoch from now() - created_at)::float / 86400 d from rcs_profiles where id = $1`, [meId]);
  if ((me?.d ?? 0) < PHASE2_DEFAULTS.inviterMinAgeDays) throw new ApiError(403, "account_too_new");
  const recent = await q1<{ n: number }>(`select count(*)::int n from rcs_invitations where inviter_id = $1 and created_at > now() - interval '30 days'`, [meId]);
  if ((recent?.n ?? 0) >= PHASE2_DEFAULTS.invitesPer30Days) throw new ApiError(429, "invite_limit", undefined, { limit: PHASE2_DEFAULTS.invitesPer30Days });
  const code = randomBytes(18).toString("base64url");
  const { 0: row } = await q<{ id: string; expires_at: string }>(
    `insert into rcs_invitations (code_hash, inviter_id, note, expires_at) values ($1,$2,$3, now() + ($4 || ' days')::interval) returning id, expires_at`,
    [hashCode(code), meId, note, String(PHASE2_DEFAULTS.inviteValidDays)]);
  await audit({ actorId: userId, orgId: null, action: "rcs.invite.create", targetType: "rcs_invitation", targetId: row.id });
  return { id: row.id, code, expiresAt: row.expires_at };
}

export async function myInvitations(meId: string) {
  return q(`select i.id, i.note, i.expires_at, i.used_at, p.handle used_by_handle, i.created_at from rcs_invitations i left join rcs_profiles p on p.id = i.used_by where i.inviter_id = $1 order by i.created_at desc`, [meId]);
}

/** Inside the signup transaction: claims the code (single use) and returns the inviter. */
export async function claimInvitation(c: PoolClient, code: string | null): Promise<{ id: string; inviter: string | null }> {
  if (!code) throw new ApiError(403, "invitation_required");
  const r = await c.query<{ id: string; inviter_id: string | null }>(
    `select id, inviter_id from rcs_invitations where code_hash = $1 and used_at is null and expires_at > now() for update`, [hashCode(code)]);
  if (!r.rows[0]) throw new ApiError(403, "invitation_invalid");
  return { id: r.rows[0].id, inviter: r.rows[0].inviter_id };
}

// ---------- rate limiting ----------

export const LIMITS = {
  signup: { max: 5, windowSec: 3600 },
  invite: { max: 10, windowSec: 86_400 },
  verify: { max: 30, windowSec: 3600 },
  vote: { max: 60, windowSec: 3600 },
  audit: { max: 5, windowSec: 86_400 },
  auditItem: { max: 60, windowSec: 3600 },
  pledge: { max: 20, windowSec: 86_400 },
  simulate: { max: 10, windowSec: 3600 },
  write: { max: 300, windowSec: 3600 },
} as const;

/** Client address as seen by the app. Behind a proxy, only trust X-Forwarded-For set by that proxy. */
export function clientKey(req: NextRequest): string {
  return (req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local").slice(0, 64);
}

/**
 * Fixed-window counter in the database, so every app instance shares it. Throws 429 with the time to
 * wait. Old windows are pruned opportunistically.
 */
export async function rateLimit(kind: keyof typeof LIMITS, who: string) {
  // Tests that create many accounts switch limits off; this switch is ignored in production.
  if (process.env.RCS_RATE_LIMITS === "off" && process.env.NODE_ENV !== "production") return;
  const { max, windowSec } = LIMITS[kind];
  const key = `${kind}:${who}`;
  const r = await q1<{ count: number; window_start: Date }>(
    `insert into rcs_rate_limits (key, window_start, count) values ($1, to_timestamp(floor(extract(epoch from now()) / $2) * $2), 1)
     on conflict (key, window_start) do update set count = rcs_rate_limits.count + 1 returning count, window_start`, [key, windowSec]);
  if (Math.random() < 0.01) await q(`delete from rcs_rate_limits where window_start < now() - interval '2 days'`);
  if (r && r.count > max) {
    const retry = Math.max(1, Math.ceil((new Date(r.window_start).getTime() + windowSec * 1000 - Date.now()) / 1000));
    throw new ApiError(429, "rate_limited", undefined, { retryAfterSeconds: retry, limit: max, windowSeconds: windowSec });
  }
}

// ---------- transparency ----------

/** What members can check about administrative power and the integrity of the record. */
export async function transparency() {
  const [admins, log, ledger, mode] = await Promise.all([
    q1<{ n: number }>(`select count(*)::int n from users where role = 'platform_admin' and disabled = false`),
    q<{ id: string; old_role: string | null; new_role: string | null; old_disabled: boolean | null; new_disabled: boolean | null; db_user: string; at: Date; handle: string | null }>(
      `select l.id::text, l.old_role, l.new_role, l.old_disabled, l.new_disabled, l.db_user, l.at, p.handle
         from rcs_privilege_log l left join rcs_profiles p on p.user_id = l.user_id
        where l.old_role = 'platform_admin' or l.new_role = 'platform_admin' or l.old_disabled is distinct from l.new_disabled or l.old_role is distinct from l.new_role
        order by l.id desc limit 100`),
    q1<{ n: number; head: string | null }>(`select count(*)::int n, (select entry_hash from rcs_ledger order by seq desc limit 1) head from rcs_ledger`),
    Promise.resolve(signupMode()),
  ]);
  return {
    platformAdmins: admins?.n ?? 0,
    platformAdminAccessToRcs: "none in the application: RCS routes accept only the rcs_member role",
    privilegeChanges: log,
    ledger: { entries: ledger?.n ?? 0, head: ledger?.head ?? null },
    signupMode: mode,
    rateLimits: LIMITS,
    limits: [
      "noindex / noai / noimageai headers and robots tags ask crawlers and AI developers not to index or train on these pages. They are requests that well-behaved parties honour; they do not technically prevent copying or collection by anyone who ignores them.",
      "A database administrator can read and change rows directly. Changes to ledgered records are detected by the ledger check; changes of role or account status are logged by a database trigger. Neither can stop a superuser who disables the triggers.",
      "Deleting an account removes or anonymises records in this database. Copies already made by others, and backups kept by the operator until they roll over, are not recalled.",
      "Rate limits are per account or per client address. Addresses can be shared or changed; the limits slow abuse, they do not identify people.",
    ],
  };
}
