/**
 * The local outbox (rcs_outbox). No mail provider is connected to this build: connecting one is a paid
 * contract and needs approval. During the invitation-only beta an operator reads a waiting message and
 * passes the code to the member by another channel, then marks it delivered.
 *
 *   npx tsx --env-file=.env.local scripts/outbox.mts              list waiting messages (no bodies)
 *   npx tsx --env-file=.env.local scripts/outbox.mts --show 12    print message 12 in full
 *   npx tsx --env-file=.env.local scripts/outbox.mts --mark 12    mark message 12 delivered
 *   npx tsx --env-file=.env.local scripts/outbox.mts --deliver-dev   development only: print and mark every waiting message
 */
import { Client } from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const args = process.argv.slice(2);
const c = new Client({ connectionString: url });
await c.connect();
try {
  const id = (flag: string) => { const v = Number(args[args.indexOf(flag) + 1]); if (!Number.isInteger(v)) throw new Error(`${flag} needs a message id`); return v; };
  if (args.includes("--show")) {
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
    const r = await c.query(`select id, to_address, subject, created_at from rcs_outbox where delivered_at is null order by id`);
    if (!r.rowCount) console.log("outbox empty");
    for (const m of r.rows) console.log(`#${m.id}\t${m.created_at.toISOString()}\t${m.to_address}\t${m.subject}`);
  }
} finally {
  await c.end();
}
