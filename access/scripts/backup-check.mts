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
import { contentHash, entryHash, fieldsOf, GENESIS, LEDGER_SQL, type RecordType } from "../src/lib/rcs/ledger-core";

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
  const src = new Client({ connectionString: url }), dst = new Client({ connectionString: scratchUrl });
  await src.connect(); await dst.connect();
  try {
    const tables = (await src.query<{ t: string }>(`select tablename t from pg_tables where schemaname = 'public' order by 1`)).rows.map((r) => r.t);
    const diff: string[] = [];
    for (const t of tables) {
      const [a, b] = await Promise.all([src.query(`select count(*)::bigint n from "${t}"`), dst.query(`select count(*)::bigint n from "${t}"`)]);
      if (a.rows[0].n !== b.rows[0].n) diff.push(`${t}: ${a.rows[0].n} → ${b.rows[0].n}`);
    }
    const head = async (c: Client) => (await c.query(`select count(*)::int n, (select entry_hash from rcs_ledger order by seq desc limit 1) h from rcs_ledger`)).rows[0];
    const [hs, hd] = await Promise.all([head(src), head(dst)]);
    const v = await verify(dst);
    console.log(`tables ${tables.length}, row-count differences ${diff.length}${diff.length ? `: ${diff.join("; ")}` : ""}`);
    console.log(`ledger source ${hs.n} / ${hs.h}\nledger restore ${hd.n} / ${hd.h}`);
    console.log(`restored chain intact ${v.chainIntact}, records checked ${v.records}, mismatches ${v.mismatches}`);
    ok = diff.length === 0 && hs.n === hd.n && hs.h === hd.h && v.chainIntact && v.mismatches === 0;
  } finally { await src.end(); await dst.end(); }
} finally {
  if (!args.includes("--keep-db")) await admin.query(`drop database if exists ${scratch}`);
  await admin.end();
}
console.log(ok ? "RESTORE CHECK PASSED" : "RESTORE CHECK FAILED");
process.exit(ok ? 0 : 1);

async function verify(c: Client) {
  const es = (await c.query(`select seq, record_type, record_id, content_hash, prev_hash, entry_hash, at, record_deleted from rcs_ledger order by seq`)).rows;
  let prev = GENESIS, chainIntact = true;
  const latest = new Map<string, { content: string; deleted: boolean }>();
  for (const e of es) {
    if (e.prev_hash !== prev || e.entry_hash !== entryHash(prev, e.record_type, e.record_id, e.content_hash, e.at.toISOString(), e.record_deleted)) chainIntact = false;
    prev = e.entry_hash;
    latest.set(`${e.record_type}:${e.record_id}`, { content: e.content_hash, deleted: e.record_deleted });
  }
  let records = 0, mismatches = 0;
  for (const type of Object.keys(LEDGER_SQL) as RecordType[]) {
    for (const row of (await c.query(LEDGER_SQL[type])).rows) {
      records++;
      const l = latest.get(`${type}:${String(row.id)}`);
      if (!l || l.deleted || l.content !== contentHash(type, fieldsOf(row))) mismatches++;
    }
  }
  return { chainIntact, records, mismatches };
}
