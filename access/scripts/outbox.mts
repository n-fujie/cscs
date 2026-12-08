/**
 * The outbox (rcs_outbox). Every message the service sends waits here first.
 *   - With SMTP configured (SMTP_HOST, SMTP_PORT, SMTP_SECURE=tls|starttls|none, SMTP_USER, SMTP_PASS,
 *     MAIL_FROM), --send delivers waiting messages. SMTP_SECURE=none is allowed only to this machine
 *     (the local capture server, npm run mail:sink). No production provider is contracted: choosing one
 *     needs the owner's approval (docs/DEPLOY.md lists free-tier candidates and the settings).
 *   - Without SMTP, an operator reads a waiting message, passes it on by another channel and marks it.
 *
 *   npx tsx --env-file=.env.local scripts/outbox.mts --send       deliver waiting messages over SMTP
 *   npx tsx --env-file=.env.local scripts/outbox.mts              list waiting messages (no bodies)
 *   npx tsx --env-file=.env.local scripts/outbox.mts --show 12    print message 12 in full
 *   npx tsx --env-file=.env.local scripts/outbox.mts --mark 12    mark message 12 delivered
 *   npx tsx --env-file=.env.local scripts/outbox.mts --deliver-dev   development only: print and mark every waiting message
 */
import { Client } from "pg";
import { smtpConfigFromEnv } from "../src/lib/mail/smtp";
import { deliverPending } from "../src/lib/mail/deliver";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const args = process.argv.slice(2);
const c = new Client({ connectionString: url });
await c.connect();
try {
  const id = (flag: string) => { const v = Number(args[args.indexOf(flag) + 1]); if (!Number.isInteger(v)) throw new Error(`${flag} needs a message id`); return v; };
  if (args.includes("--send")) {
    const cfg = smtpConfigFromEnv();
    if (!cfg) throw new Error("SMTP is not configured (SMTP_HOST and MAIL_FROM are required)");
    const r = await deliverPending(c, cfg);
    console.log(`sent ${r.sent}, failed ${r.failed} (failed messages are retried up to 5 times)`);
  } else if (args.includes("--show")) {
    const r = await c.query(`select id, to_address, subject, body, created_at, delivered_at from rcs_outbox where id = $1`, [id("--show")]);
    if (!r.rows[0]) throw new Error("no such message");
    const m = r.rows[0];
    console.log(`#${m.id} to ${m.to_address}\n${m.subject}\n\n${m.body}\n\n(created ${m.created_at.toISOString()}${m.delivered_at ? `, delivered ${m.delivered_at.toISOString()}` : ", waiting"})`);
  } else if (args.includes("--mark")) {
    const r = await c.query(`update rcs_outbox set delivered_at = now() where id = $1 and delivered_at is null returning id`, [id("--mark")]);
    console.log(r.rowCount ? "marked delivered" : "nothing to mark (unknown id or already delivered)");
  } else if (args.includes("--deliver-dev")) {
    if (process.env.NODE_ENV === "production") throw new Error("--deliver-dev is refused in production");
    const r = await c.query(`update rcs_outbox set delivered_at = now() where delivered_at is null returning id, to_address, subject, body`);
    for (const m of r.rows) console.log(`--- #${m.id} to ${m.to_address}\n${m.subject}\n\n${m.body}\n`);
    console.log(`${r.rowCount} message(s) printed and marked delivered`);
  } else {
    const r = await c.query(`select id, to_address, subject, kind, attempts, last_error, created_at from rcs_outbox where delivered_at is null order by id`);
    if (!r.rowCount) console.log("outbox empty");
    for (const m of r.rows) console.log(`#${m.id}\t${m.created_at.toISOString()}\t${m.kind}\t${m.to_address}\t${m.subject}${m.attempts ? `\t(attempts ${m.attempts}: ${m.last_error ?? ""})` : ""}`);
  }
} finally {
  await c.end();
}
