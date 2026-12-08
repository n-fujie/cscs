/**
 * Delivers waiting outbox messages over SMTP. Shared by scripts/outbox.mts --send and the tests.
 * Each message is claimed in its own transaction (FOR UPDATE SKIP LOCKED), so two runners never send
 * the same message; failures are counted and retried up to five times.
 */
import type { Client, PoolClient } from "pg";
import { sendMail, type SmtpConfig } from "./smtp";

export const MAX_ATTEMPTS = 5;

export async function deliverPending(c: Client | PoolClient, cfg: SmtpConfig, limit = 50) {
  let sent = 0, failed = 0;
  for (let i = 0; i < limit; i++) {
    await c.query("begin");
    const r = await c.query<{ id: string; to_address: string; subject: string; body: string }>(
      `select id, to_address, subject, body from rcs_outbox
        where delivered_at is null and attempts < $1 order by id limit 1 for update skip locked`, [MAX_ATTEMPTS]);
    const m = r.rows[0];
    if (!m) { await c.query("commit"); break; }
    try {
      await sendMail(cfg, { to: m.to_address, subject: m.subject, body: m.body });
      await c.query(`update rcs_outbox set delivered_at = now(), attempts = attempts + 1, last_error = null, sent_via = $2 where id = $1`, [m.id, `smtp:${cfg.host}`]);
      sent++;
    } catch (e) {
      await c.query(`update rcs_outbox set attempts = attempts + 1, last_error = $2 where id = $1`, [m.id, String((e as Error).message).slice(0, 300)]);
      failed++;
    }
    await c.query("commit");
  }
  return { sent, failed };
}
