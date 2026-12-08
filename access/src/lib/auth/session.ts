import "server-only";
import { cookies } from "next/headers";
import { q, q1 } from "@/lib/db";
import { newToken, sha256, verifyPassword } from "./password";
import type { Role } from "./permissions";
import { NOTICES, notifySecurity } from "@/lib/mail";
import { noteDevice } from "./recovery";

export const SESSION_COOKIE = "cscs_session";
const SESSION_HOURS = 8;
/** A session unused for this long ends, even before it expires. */
export const SESSION_IDLE_MINUTES = 120;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  orgId: string | null;
  orgName: string | null;
};

type UserRow = {
  id: string;
  email: string;
  display_name: string;
  role: Role;
  org_id: string | null;
  org_name: string | null;
};

function toUser(r: UserRow): SessionUser {
  return { id: r.id, email: r.email, displayName: r.display_name, role: r.role, orgId: r.org_id, orgName: r.org_name };
}

export async function userForToken(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token) return null;
  const row = await q1<UserRow>(
    `select u.id, u.email, u.display_name, u.role, u.org_id, o.name as org_name
       from sessions s join users u on u.id = s.user_id
       left join organizations o on o.id = u.org_id
      where s.token_hash = $1 and s.expires_at > now() and s.last_seen_at > now() - ($2 || ' minutes')::interval and u.disabled = false`,
    [sha256(token), String(SESSION_IDLE_MINUTES)],
  );
  // Record use at most every five minutes, so idle sessions can be told apart from active ones.
  if (row) await q(`update sessions set last_seen_at = now() where token_hash = $1 and last_seen_at < now() - interval '5 minutes'`, [sha256(token)]);
  return row ? toUser(row) : null;
}

/** Reads the session cookie. Use inside a <Suspense> boundary or a Route Handler. */
export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return userForToken(token);
}

export type LoginResult =
  | { ok: true; token: string; user: SessionUser; expires: Date }
  | { ok: false; reason: "invalid" | "locked" };

export async function login(email: string, password: string, userAgent?: string | null): Promise<LoginResult> {
  const row = await q1<UserRow & { password_hash: string; failed_logins: number; locked_until: Date | null; disabled: boolean }>(
    `select u.*, o.name as org_name from users u left join organizations o on o.id = u.org_id where lower(u.email) = lower($1)`,
    [email],
  );
  if (!row || row.disabled) {
    // Spend comparable time so response timing does not reveal which emails exist.
    await verifyPassword(password, "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + "A".repeat(86));
    return { ok: false, reason: "invalid" };
  }
  if (row.locked_until && row.locked_until > new Date()) return { ok: false, reason: "locked" };
  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) {
    const locked = await q<{ id: string }>(
      `update users set failed_logins = failed_logins + 1,
              locked_until = case when failed_logins + 1 >= $2 then now() + ($3 || ' minutes')::interval else locked_until end
        where id = $1 returning case when failed_logins = $2 then id end as id`,
      [row.id, MAX_FAILED, String(LOCK_MINUTES)],
    );
    if (locked[0]?.id) await notifySecurity(row.id, NOTICES.locked);
    return { ok: false, reason: "invalid" };
  }
  await q(`update users set failed_logins = 0, locked_until = null where id = $1`, [row.id]);
  const token = newToken();
  const expires = new Date(Date.now() + SESSION_HOURS * 3600_000);
  await q(`insert into sessions (token_hash, user_id, expires_at, user_agent) values ($1, $2, $3, $4)`, [sha256(token), row.id, expires, userAgent ? userAgent.slice(0, 200) : null]);
  await q(`delete from sessions where expires_at < now()`);
  await noteDevice(row.id, userAgent);
  return { ok: true, token, user: toUser(row), expires };
}

export async function logout(token: string | undefined | null): Promise<void> {
  if (token) await q(`delete from sessions where token_hash = $1`, [sha256(token)]);
}

/** The member's own sessions. The id shown is a prefix of the token hash: it identifies, it cannot be used to sign in. */
export async function listSessions(userId: string, currentToken: string | null | undefined) {
  const cur = currentToken ? sha256(currentToken) : null;
  const rows = await q<{ token_hash: string; created_at: Date; last_seen_at: Date; expires_at: Date; user_agent: string | null }>(
    `select token_hash, created_at, last_seen_at, expires_at, user_agent from sessions where user_id = $1 and expires_at > now() order by last_seen_at desc`, [userId]);
  return rows.map((r) => ({ id: r.token_hash.slice(0, 16), createdAt: r.created_at, lastSeenAt: r.last_seen_at, expiresAt: r.expires_at, userAgent: r.user_agent, current: r.token_hash === cur,
    idle: r.last_seen_at.getTime() < Date.now() - SESSION_IDLE_MINUTES * 60_000 }));
}

/** Ends one session by id prefix, or every session except the current one. */
export async function revokeSessions(userId: string, currentToken: string | null | undefined, id: string | "others") {
  const cur = currentToken ? sha256(currentToken) : "";
  const r = id === "others"
    ? await q(`delete from sessions where user_id = $1 and token_hash <> $2 returning 1`, [userId, cur])
    : await q(`delete from sessions where user_id = $1 and left(token_hash, 16) = $2 returning 1`, [userId, id]);
  if (id === "others" && r.length) await notifySecurity(userId, NOTICES.sessionsEnded);
  return r.length;
}
