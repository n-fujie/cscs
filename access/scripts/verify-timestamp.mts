/**
 * Operator tool: verifies the signature of an evidence record's RFC 3161 token with local OpenSSL and
 * records the result. Only this step can mark a timestamp "verified".
 *
 *   npm run ts:verify -- <evidence-id> --ca ca.pem [--untrusted tsa.pem]
 *
 * Needs DATABASE_URL. No network access; the CA certificate is supplied by the operator, and its SHA-256
 * is stored with the result so members can see what it was checked against.
 */
import { Client } from "pg";
import { checkTimestamp } from "../src/lib/rcs/timestamp";
import { verifyTokenSignature } from "../src/lib/rcs/timestamp-verify";

const [id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const opt = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const ca = opt("ca");
if (!id || !ca) { console.error("usage: verify-timestamp <evidence-id> --ca ca.pem [--untrusted tsa.pem]"); process.exit(2); }
const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const { rows } = await db.query<{ sha256: string | null; ts_token: string | null }>(`select sha256, ts_token from rcs_evidence where id = $1`, [id]);
if (!rows[0]?.ts_token || !rows[0].sha256) { console.error("no token or no hash on this record"); process.exit(1); }
const imprint = checkTimestamp(rows[0].sha256, rows[0].ts_token);
const sig = imprint.status === "imprint_matches" ? verifyTokenSignature(rows[0].ts_token, rows[0].sha256, ca, opt("untrusted")) : null;
const status = sig ? (sig.ok ? "signature_verified" : "signature_failed") : imprint.status;
await db.query(`update rcs_evidence set ts_check_status = $2, ts_checked = $3, ts_check_detail = $4, ts_checked_at = now() where id = $1`,
  [id, status, status === "signature_verified", JSON.stringify({ ...imprint, caSha256: sig?.caSha256, tool: sig?.tool, output: sig?.output })]);
await db.end();
console.log(JSON.stringify({ id, status, caSha256: sig?.caSha256 }, null, 1));
