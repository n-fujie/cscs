/**
 * Makes a database dump and proves that it restores: the dump is restored into a scratch database on the
 * same server, every table's row count is compared with the source, the ledger head must match, and the
 * hash chain plus every ledgered record is re-verified inside the restored copy. The scratch database is
 * dropped afterwards. Nothing is uploaded anywhere: where dumps are kept, and how often this runs, is an
 * operator decision (off-site storage would be a contract and needs approval).
 *
 *   npx tsx --env-file=.env.local scripts/backup-check.mts [--out .backups] [--keep-db]
 *
 * Exit code 0 only when the restore matches. Needs pg_dump and pg_restore of the server's major version (set
 * PG_BIN to their directory if the ones on PATH are older) and the right to create databases.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { compareRestore } from "./lib/restore-verify";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const args = process.argv.slice(2);
const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : ".backups";
mkdirSync(out, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "");
const file = join(out, `cscs-${stamp}.dump`);
const bin = (name: string) => (process.env.PG_BIN ? join(process.env.PG_BIN, name) : name);

execFileSync(bin("pg_dump"), ["--format=custom", "--no-owner", "--file", file, url], { stdio: "inherit" });
const sha = createHash("sha256").update(readFileSync(file)).digest("hex");
console.log(`dump ${file}\nsha256 ${sha}`);

const scratch = `cscs_restore_check_${stamp.toLowerCase()}`;
const admin = new Client({ connectionString: url });
await admin.connect();
await admin.query(`create database ${scratch}`);
const scratchUrl = (() => { const u = new URL(url); u.pathname = `/${scratch}`; return u.toString(); })();
let ok = false;
try {
  execFileSync(bin("pg_restore"), ["--no-owner", "--exit-on-error", "--dbname", scratchUrl, file], { stdio: "inherit" });
  const r = await compareRestore(url, scratchUrl);
  console.log(`tables ${r.tables}, row-count differences ${r.diff.length}${r.diff.length ? `: ${r.diff.join("; ")}` : ""}`);
  console.log(`ledger source ${r.ledger.source.n} / ${r.ledger.source.h}\nledger restore ${r.ledger.restored.n} / ${r.ledger.restored.h}`);
  console.log(`restored chain intact ${r.chainIntact}, records checked ${r.records}, mismatches ${r.mismatches}`);
  ok = r.ok;
} finally {
  if (!args.includes("--keep-db")) await admin.query(`drop database if exists ${scratch}`);
  await admin.end();
}
console.log(ok ? "RESTORE CHECK PASSED" : "RESTORE CHECK FAILED");
process.exit(ok ? 0 : 1);
