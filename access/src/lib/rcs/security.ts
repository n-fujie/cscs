import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import type { PoolClient } from "pg";
import { q, q1 } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { PHASE2_DEFAULTS } from "./constants";
import { modeAllows } from "@/lib/mode";
import { appBaseUrl } from "@/lib/mail";

// ---------- registration mode ----------

/**
 * RCS_SIGNUP: "invite", "open" or "closed". Unset, the service mode decides: open in the Public Synthetic
 * Demo and Public Service, invitation-only otherwise. "open" in a production build is honoured only in
 * those two modes; anywhere else it falls back to invitation-only.
 */
export function signupMode(): "invite" | "open" | "closed" {
  const m = process.env.RCS_SIGNUP;
  const modeOpen = modeAllows().openSignup;
  if (m === "closed") return "closed";
  if (m === "open" && (process.env.NODE_ENV !== "production" || modeOpen)) return "open";
  if (!m && modeOpen) return "open";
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
  return q(`select i.id, i.note, i.expires_at, i.used_at, i.revoked_at, p.handle used_by_handle, i.created_at from rcs_invitations i left join rcs_profiles p on p.id = i.used_by where i.inviter_id = $1 order by i.created_at desc`, [meId]);
}

/** The inviter withdraws an unused invitation. A used or expired one cannot be revoked (nothing to revoke). */
export async function revokeInvitation(meId: string, userId: string, id: string) {
  const r = await q(`update rcs_invitations set revoked_at = now() where id = $1 and inviter_id = $2 and used_at is null and revoked_at is null returning id`, [id, meId]);
  if (!r.length) throw new ApiError(404, "not_found");
  await audit({ actorId: userId, orgId: null, action: "rcs.invite.revoke", targetType: "rcs_invitation", targetId: id });
}

/** Inside the signup transaction: claims the code (single use, row-locked) and returns the inviter. */
export async function claimInvitation(c: PoolClient, code: string | null): Promise<{ id: string; inviter: string | null }> {
  if (!code) throw new ApiError(403, "invitation_required");
  const r = await c.query<{ id: string; inviter_id: string | null }>(
    `select id, inviter_id from rcs_invitations where code_hash = $1 and used_at is null and revoked_at is null and expires_at > now() for update`, [hashCode(code)]);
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
  // Per client, across accounts (the per-account lockout is in auth/session.ts).
  login: { max: 30, windowSec: 900 },
  // Appeal letters sent to the AI provider for polishing (cost and abuse).
  aiPolish: { max: 20, windowSec: 3600 },
  // Password-reset requests per client (each account is also limited to three an hour).
  reset: { max: 10, windowSec: 3600 },
  // Local AI research assistance (machine time).
  aiAssist: { max: 30, windowSec: 3600 },
  write: { max: 300, windowSec: 3600 },
} as const;

/**
 * A rate-limit key for the client, never the address itself. The address (behind a proxy, only trust
 * X-Forwarded-For set by that proxy) is hashed with a salt that changes every day and is deleted after two
 * days, so stored counters cannot be linked back to an address once the salt is gone.
 */
export async function clientKey(req: NextRequest): Promise<string> {
  const addr = (req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local").slice(0, 64);
  await q(`insert into rcs_rate_salts (day) values (current_date) on conflict (day) do nothing`);
  const s = await q1<{ salt: string }>(`select salt from rcs_rate_salts where day = current_date`);
  if (Math.random() < 0.05) await q(`delete from rcs_rate_salts where day < current_date - 1`);
  return "c:" + createHash("sha256").update(`${s!.salt}|${addr}`).digest("hex").slice(0, 32);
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
  const [admins, log, ledger, mode, actions, checkpoints, outbox] = await Promise.all([
    q1<{ n: number }>(`select count(*)::int n from users where role = 'platform_admin' and disabled = false`),
    q<{ id: string; old_role: string | null; new_role: string | null; old_disabled: boolean | null; new_disabled: boolean | null; db_user: string; at: Date; handle: string | null; approved: boolean }>(
      `select l.id::text, l.old_role, l.new_role, l.old_disabled, l.new_disabled, l.db_user, l.at, p.handle,
              exists (select 1 from rcs_admin_actions a where a.id = l.admin_action_id and a.approved_by is not null) approved
         from rcs_privilege_log l left join rcs_profiles p on p.user_id = l.user_id
        where l.old_role = 'platform_admin' or l.new_role = 'platform_admin' or l.old_disabled is distinct from l.new_disabled or l.old_role is distinct from l.new_role
        order by l.id desc limit 100`),
    q1<{ n: number; head: string | null }>(`select count(*)::int n, (select entry_hash from rcs_ledger order by seq desc limit 1) head from rcs_ledger`),
    Promise.resolve(signupMode()),
    q<{ id: string; action: string; proposed_by: string; approved_by: string | null; executed_at: Date | null; created_at: Date }>(
      `select id, action, proposed_by, approved_by, executed_at, created_at from rcs_admin_actions order by created_at desc limit 50`),
    q<{ seq: string; head_hash: string; entries: number; created_at: Date; handle: string | null }>(
      `select c.seq::text, c.head_hash, c.entries, c.created_at, p.handle from rcs_ledger_checkpoints c left join rcs_profiles p on p.id = c.created_by order by c.created_at desc limit 20`),
    q1<{ n: number }>(`select count(*)::int n from rcs_outbox where delivered_at is null`),
  ]);
  return {
    platformAdmins: admins?.n ?? 0,
    platformAdminAccessToRcs: "none in the application: RCS routes accept only the rcs_member role",
    privilegeChanges: log,
    ledger: { entries: ledger?.n ?? 0, head: ledger?.head ?? null },
    signupMode: mode,
    betaGates: betaGatesOn(),
    adminActions: actions,
    unapprovedPrivilegeChanges: log.filter((l) => l.old_role !== null && !l.approved).length,
    checkpoints,
    outboxWaiting: outbox?.n ?? 0,
    sessionPolicy: { hours: 8, idleMinutes: 120, endsOnRoleOrPasswordChange: true },
    backups: { configured: false, note: "No scheduled backups run in this research build. scripts/backup-check.mts makes a dump and proves it restores (row counts and ledger head match); scheduling it is an operator decision." },
    rateLimits: LIMITS,
    limits: [
      "noindex / noai / noimageai headers and robots tags ask crawlers and AI developers not to index or train on these pages. They are requests that well-behaved parties honour; they do not technically prevent copying or collection by anyone who ignores them.",
      "A database administrator can read and change rows directly. Changes to ledgered records are detected by the ledger check; changes of role or account status are logged by a database trigger. Neither can stop a superuser who disables the triggers.",
      "Deleting an account removes or anonymises records in this database. Copies already made by others are not recalled.",
      "The database records whether a role or account-status change belonged to an approved two-person action (proposed by one platform admin, approved by another, via /api/v1/platform/admin-actions). A database superuser can still make changes directly; those show here as unapproved.",
      "No mail provider is connected (that would be a paid contract and needs approval). Confirmation codes wait in a local outbox that an operator delivers by hand; members enter them on the Account page.",
      "Rate limits are per account or per client address. Addresses can be shared or changed; the limits slow abuse, they do not identify people.",
    ],
  };
}

// ---------- closed beta: email verification and consent ----------

/**
 * RCS_BETA_GATES: "on" requires a verified email address and current consent before a member can act on
 * shared records (verify, vote, pledge, open audits, join opportunities, register works …). Reading,
 * exporting, deleting the account, giving or withdrawing consent and managing sessions are never gated:
 * leaving must always be possible.
 *
 * Phase 9: members confirm the address and give consent at /rcs/account (routes under
 * /api/v1/rcs/onboarding). The gates are on by default in production and off in development and tests;
 * RCS_BETA_GATES=on|off overrides either way.
 */
export function betaGatesOn() {
  const v = process.env.RCS_BETA_GATES;
  if (v === "on") return true;
  if (v === "off") return false;
  return process.env.NODE_ENV === "production";
}

export const CONSENT_VERSION = "rcs-closed-beta-2026-12";
export const CONSENT_SCOPES = {
  records: "My contributions, evidence descriptions and hashes, verifications and votes are stored in this research build and shown to other members as each record's visibility allows.",
  verification: "Other members may verify, contest or answer my records; disagreements are recorded, never settled automatically.",
  research: "Optional: aggregate, de-identified counts may be used to evaluate this closed beta. Never individual records, never outside the project.",
};

const tokenHash = (t: string) => createHash("sha256").update(`rcs-email:${t}`).digest("hex");

/**
 * Creates an email verification token. No mail provider is connected to this build: the message is
 * placed in rcs_outbox; scripts/outbox.mts lists it (and, outside production, prints and marks it
 * delivered). Connecting a real mail provider is a paid contract and needs approval. The token is stored hashed.
 */
export async function issueEmailVerification(c: PoolClient | null, userId: string, email: string) {
  const token = randomBytes(24).toString("base64url");
  const run = (sql: string, p: unknown[]) => (c ? c.query(sql, p) : q(sql, p));
  await run(`insert into rcs_email_tokens (token_hash, user_id, purpose, expires_at) values ($1,$2,'verify_email', now() + interval '3 days')`, [tokenHash(token), userId]);
  await run(`insert into rcs_outbox (to_address, subject, body, kind) values ($1,$2,$3,'verify_email')`, [email, "CSCS: メールアドレスの確認 / Confirm your email address",
    `アカウント画面（${appBaseUrl()}/ja/rcs/account）で、3日以内に次のコードを入力してください。\nEnter this code on the account page (${appBaseUrl()}/en/rcs/account) within 3 days:\n\n${token}\n\n登録した覚えがない場合は無視してください。If you did not sign up, ignore this message.`]);
  return token;
}

export async function verifyEmail(userId: string, token: string) {
  const r = await q(`update rcs_email_tokens set used_at = now() where token_hash = $1 and user_id = $2 and purpose = 'verify_email' and used_at is null and expires_at > now() returning user_id`, [tokenHash(token), userId]);
  if (!r.length) throw new ApiError(422, "token_invalid");
  await q(`update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1`, [userId]);
  await audit({ actorId: userId, orgId: null, action: "rcs.email.verified", targetType: "user", targetId: userId });
}

export async function resendVerification(userId: string) {
  const u = await q1<{ email: string; verified: boolean }>(`select email, email_verified_at is not null verified from users where id = $1`, [userId]);
  if (!u || u.verified) throw new ApiError(409, "already_verified");
  const recent = await q1<{ n: number }>(`select count(*)::int n from rcs_email_tokens where user_id = $1 and created_at > now() - interval '1 hour'`, [userId]);
  if ((recent?.n ?? 0) >= 3) throw new ApiError(429, "rate_limited", undefined, { retryAfterSeconds: 3600 });
  await issueEmailVerification(null, userId, u.email);
}

export async function giveConsent(meId: string, userId: string, version: string, scopes: Record<string, boolean>) {
  if (version !== CONSENT_VERSION) throw new ApiError(409, "consent_version_changed", undefined, { current: CONSENT_VERSION });
  await q(`update rcs_consents set withdrawn_at = now() where profile_id = $1 and withdrawn_at is null`, [meId]);
  await q(`insert into rcs_consents (profile_id, version, scopes) values ($1,$2,$3)`, [meId, version, JSON.stringify(scopes)]);
  await audit({ actorId: userId, orgId: null, action: "rcs.consent.give", targetType: "rcs_profile", targetId: meId, detail: { version } });
}

/** Withdrawing consent stops further participation. Records stay until the member deletes the account. */
export async function withdrawConsent(meId: string, userId: string) {
  await q(`update rcs_consents set withdrawn_at = now() where profile_id = $1 and withdrawn_at is null`, [meId]);
  await audit({ actorId: userId, orgId: null, action: "rcs.consent.withdraw", targetType: "rcs_profile", targetId: meId });
}

export async function onboardingState(meId: string, userId: string) {
  const r = await q1<{ verified: Date | null; consent: { version: string; scopes: Record<string, boolean>; given_at: Date } | null; works: number; verifications: number }>(
    `select u.email_verified_at verified,
            (select json_build_object('version', c.version, 'scopes', c.scopes, 'given_at', c.given_at) from rcs_consents c where c.profile_id = $1 and c.withdrawn_at is null order by c.given_at desc limit 1) consent,
            (select count(*)::int from rcs_works w where w.owner_id = $1) works,
            (select count(*)::int from rcs_verifications v where v.verifier_id = $1) verifications
       from users u where u.id = $2`, [meId, userId]);
  const consentCurrent = r?.consent?.version === CONSENT_VERSION;
  return { gates: betaGatesOn(), emailVerified: !!r?.verified, consent: r?.consent ?? null, consentCurrent, consentVersion: CONSENT_VERSION, scopes: CONSENT_SCOPES, works: r?.works ?? 0, verifications: r?.verifications ?? 0, canParticipate: !betaGatesOn() || (!!r?.verified && consentCurrent) };
}

/** Throws unless the member may act on shared records (see betaGatesOn). */
export async function assertParticipant(meId: string, userId: string) {
  if (!betaGatesOn()) return;
  const r = await q1<{ verified: boolean; consent: boolean }>(
    `select u.email_verified_at is not null verified, exists (select 1 from rcs_consents c where c.profile_id = $1 and c.version = $3 and c.withdrawn_at is null) consent from users u where u.id = $2`,
    [meId, userId, CONSENT_VERSION]);
  if (!r?.verified) throw new ApiError(403, "email_not_verified");
  if (!r.consent) throw new ApiError(403, "consent_required");
}

// ---------- ledger checkpoints ----------

/**
 * A checkpoint is the ledger head (sequence, hash, number of entries) at a moment. Members keep the
 * exported checkpoint outside this database (their own files, a message, a printed note); later,
 * anyone can check that the ledger still contains that exact entry, which detects history rewritten
 * before the checkpoint. It does not prevent rewriting, and it says nothing about entries added later.
 */
// Order by the bigint column: an output column named seq (text) would sort "99" after "193".
export async function createCheckpoint(meId: string, userId: string) {
  const h = await q1<{ seq: string; entry_hash: string; n: number }>(`select l.seq::text seq, l.entry_hash, (select count(*)::int from rcs_ledger) n from rcs_ledger l order by l.seq desc limit 1`);
  if (!h) throw new ApiError(409, "ledger_empty");
  const r = await q<{ id: string; created_at: Date }>(`insert into rcs_ledger_checkpoints (seq, head_hash, entries, created_by) values ($1,$2,$3,$4) returning id, created_at`, [h.seq, h.entry_hash, h.n, meId]);
  await audit({ actorId: userId, orgId: null, action: "rcs.ledger.checkpoint", targetType: "rcs_ledger_checkpoint", targetId: r[0].id });
  return { kind: "rcs-ledger-checkpoint", seq: Number(h.seq), headHash: h.entry_hash, entries: h.n, createdAt: r[0].created_at,
    howToCheck: "Keep this JSON outside the service. Later, POST it to /api/v1/rcs/ledger/checkpoints/verify (or use the Account page) to check that the ledger still contains this exact entry." };
}

/** Checks a checkpoint kept outside the database against the current ledger. */
export async function verifyCheckpoint(cp: { seq: number; headHash: string; entries: number }) {
  const e = await q1<{ entry_hash: string }>(`select entry_hash from rcs_ledger where seq = $1`, [cp.seq]);
  const before = await q1<{ n: number }>(`select count(*)::int n from rcs_ledger where seq <= $1`, [cp.seq]);
  const present = !!e, sameHash = e?.entry_hash === cp.headHash, sameCount = before?.n === cp.entries;
  return { present, sameHash, sameCountUpToCheckpoint: sameCount, consistent: present && sameHash && sameCount,
    note: present && sameHash && sameCount ? "The ledger still contains this checkpoint, with the same number of entries up to it." : "The ledger no longer matches this checkpoint: entries up to it were changed, removed or reordered." };
}
