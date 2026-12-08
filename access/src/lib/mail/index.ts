import "server-only";
import type { PoolClient } from "pg";
import { q } from "@/lib/db";

/**
 * Every message the service sends goes through the outbox (rcs_outbox). Delivery is a separate step
 * (scripts/outbox.mts --send, over SMTP when one is configured; by hand otherwise), so a request never
 * waits on a mail server and a failed delivery is retried. Messages are written in Japanese and English
 * because the account does not record a language. Bodies that carry a code are deleted seven days after
 * creation (maintenance purge).
 */
export type MailKind = "verify_email" | "password_reset" | "member_invite" | "security_notice";

/** Links in messages use APP_BASE_URL, never the request's Host header (which a client controls). */
export function appBaseUrl() {
  const v = process.env.APP_BASE_URL?.replace(/\/+$/, "");
  return v || "http://localhost:3020";
}

export async function queueMail(c: PoolClient | null, kind: MailKind, to: string, subject: string, body: string) {
  const sql = `insert into rcs_outbox (to_address, subject, body, kind) values ($1,$2,$3,$4)`;
  const p = [to, subject, body, kind];
  if (c) await c.query(sql, p);
  else await q(sql, p);
}

const SIGN = "\n\n— CSCS Access（研究開発版 / research build）\nこのメールは自動送信です。This message was sent automatically.";

export const MAIL = {
  passwordReset: (token: string) => ({
    subject: "CSCS: パスワードの再設定 / Reset your password",
    body: `パスワード再設定の依頼を受け付けました。1時間以内に次のリンクを開いてください。\n${appBaseUrl()}/ja/login/reset#t=${token}\n\nA password reset was requested. Open this link within 1 hour:\n${appBaseUrl()}/en/login/reset#t=${token}\n\n心当たりがない場合は何もしないでください。パスワードは変わりません。\nIf you did not ask for this, do nothing: your password stays the same.${SIGN}`,
  }),
  memberInvite: (token: string, org: string, inviter: string) => ({
    subject: "CSCS: 組織への招待 / You are invited",
    body: `${inviter} さんが「${org}」のメンバーとしてあなたを招待しました。7日以内に次のリンクを開き、パスワードを設定してください。\n${appBaseUrl()}/ja/login/accept#t=${token}\n\n${inviter} invited you to join "${org}". Open this link within 7 days and choose a password:\n${appBaseUrl()}/en/login/accept#t=${token}\n\n心当たりがない場合は無視してください。If you were not expecting this, ignore it.${SIGN}`,
  }),
  notice: (what: { ja: string; en: string }, when: Date) => ({
    subject: "CSCS: セキュリティ通知 / Security notice",
    body: `${what.ja}\n日時: ${when.toISOString()}\n\n${what.en}\nTime: ${when.toISOString()}\n\n心当たりがない場合は、パスワードを再設定し、アカウント画面で他のセッションを終了してください。\nIf this was not you, reset your password and end other sessions on the account page.${SIGN}`,
  }),
};

export const NOTICES = {
  newDevice: { ja: "新しい端末またはブラウザからログインがありました。", en: "Your account was signed in from a new device or browser." },
  passwordChanged: { ja: "パスワードが変更されました。すべてのセッションが終了しています。", en: "Your password was changed. All sessions have been ended." },
  locked: { ja: "パスワードの誤りが続いたため、アカウントを一時的にロックしました。", en: "Your account was locked for a while after repeated wrong passwords." },
  sessionsEnded: { ja: "他の端末のセッションが終了されました。", en: "Your sessions on other devices were ended." },
};

export async function notifySecurity(userId: string, what: { ja: string; en: string }) {
  const r = await q<{ email: string }>(`select email from users where id = $1`, [userId]);
  if (!r[0]) return;
  const m = MAIL.notice(what, new Date());
  await queueMail(null, "security_notice", r[0].email, m.subject, m.body);
}
