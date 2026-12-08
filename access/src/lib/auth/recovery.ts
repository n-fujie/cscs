import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { hashPassword } from "./password";
import { MAIL, NOTICES, notifySecurity, queueMail } from "@/lib/mail";

/**
 * Password reset and email invitations (Phase 10 §6). Tokens are random, stored hashed, single-use and
 * short-lived (reset 1 hour, invitation 7 days). Asking for a reset never reveals whether an address has
 * an account. Setting a password ends every session of the account (trigger in schema.sql).
 */
const tokenHash = (t: string) => createHash("sha256").update(`cscs-recovery:${t}`).digest("hex");

/** A password that can never verify: not in the scrypt$… format verifyPassword accepts. */
const UNUSABLE = "!invited-not-yet-set";

export async function requestPasswordReset(email: string): Promise<void> {
  const u = await q1<{ id: string; email: string }>(`select id, email from users where lower(email) = lower($1) and disabled = false and password_hash like 'scrypt$%'`, [email]);
  if (!u) return;
  const recent = await q1<{ n: number }>(`select count(*)::int n from rcs_email_tokens where user_id = $1 and purpose = 'password_reset' and created_at > now() - interval '1 hour'`, [u.id]);
  if ((recent?.n ?? 0) >= 3) return; // silently: the answer must not differ from an unknown address
  const token = randomBytes(24).toString("base64url");
  await tx(async (c) => {
    await c.query(`update rcs_email_tokens set used_at = now() where user_id = $1 and purpose = 'password_reset' and used_at is null`, [u.id]);
    await c.query(`insert into rcs_email_tokens (token_hash, user_id, purpose, expires_at) values ($1,$2,'password_reset', now() + interval '1 hour')`, [tokenHash(token), u.id]);
    const m = MAIL.passwordReset(token);
    await queueMail(c, "password_reset", u.email, m.subject, m.body);
    await audit({ actorId: u.id, orgId: null, action: "auth.password_reset.requested", targetType: "user", targetId: u.id }, c);
  });
}

/** Uses a reset or invitation token to set the password. Returns which kind it was. */
export async function setPasswordWithToken(token: string, password: string): Promise<"password_reset" | "member_invite"> {
  const hash = await hashPassword(password);
  const out = await tx(async (c) => {
    const r = await c.query<{ user_id: string; purpose: "password_reset" | "member_invite" }>(
      `update rcs_email_tokens set used_at = now()
        where token_hash = $1 and purpose in ('password_reset','member_invite') and used_at is null and expires_at > now()
        returning user_id, purpose`, [tokenHash(token)]);
    const t = r.rows[0];
    if (!t) throw new ApiError(422, "token_invalid");
    // Opening the link proves the address, so it is confirmed too.
    await c.query(`update users set password_hash = $2, failed_logins = 0, locked_until = null, email_verified_at = coalesce(email_verified_at, now())
                    where id = $1 and disabled = false`, [t.user_id, hash]);
    await audit({ actorId: t.user_id, orgId: null, action: t.purpose === "member_invite" ? "auth.invitation.accepted" : "auth.password_reset.done", targetType: "user", targetId: t.user_id }, c);
    return t;
  });
  if (out.purpose === "password_reset") await notifySecurity(out.user_id, NOTICES.passwordChanged);
  return out.purpose;
}

/** An organisation admin invites a member by email; the member chooses their own password. */
export async function inviteMember(orgId: string, actorId: string, m: { email: string; displayName: string; role: string }) {
  if (await q1(`select 1 from users where lower(email) = lower($1)`, [m.email])) throw new ApiError(409, "email_taken");
  const token = randomBytes(24).toString("base64url");
  return tx(async (c) => {
    const u = await c.query<{ id: string }>(`insert into users (email, password_hash, display_name, role, org_id) values ($1,$2,$3,$4,$5) returning id`,
      [m.email, UNUSABLE, m.displayName, m.role, orgId]);
    await c.query(`insert into rcs_email_tokens (token_hash, user_id, purpose, expires_at) values ($1,$2,'member_invite', now() + interval '7 days')`, [tokenHash(token), u.rows[0].id]);
    const names = await c.query<{ org: string; inviter: string }>(`select o.name org, u.display_name inviter from organizations o, users u where o.id = $1 and u.id = $2`, [orgId, actorId]);
    const mail = MAIL.memberInvite(token, names.rows[0]?.org ?? "", names.rows[0]?.inviter ?? "");
    await queueMail(c, "member_invite", m.email, mail.subject, mail.body);
    await audit({ actorId, orgId, action: "member.invite", targetType: "user", targetId: u.rows[0].id, detail: { role: m.role } }, c);
    return { id: u.rows[0].id };
  });
}

const deviceHash = (userId: string, ua: string | null | undefined) =>
  createHash("sha256").update(`${userId}|${(ua ?? "").slice(0, 200)}`).digest("hex").slice(0, 32);

/** Records the browser a login came from; a browser not seen before (after the first) gets a notice. */
export async function noteDevice(userId: string, userAgent: string | null | undefined) {
  const r = await q(`insert into known_devices (user_id, device_hash) values ($1,$2) on conflict (user_id, device_hash) do update set last_seen_at = now() returning (xmax = 0) as inserted`, [userId, deviceHash(userId, userAgent)]);
  const inserted = (r[0] as { inserted: boolean } | undefined)?.inserted;
  if (!inserted) return;
  const n = await q1<{ n: number }>(`select count(*)::int n from known_devices where user_id = $1`, [userId]);
  if ((n?.n ?? 0) > 1) await notifySecurity(userId, NOTICES.newDevice);
}
