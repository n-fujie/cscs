/**
 * Scheduled, encrypted backups (Phase 10 §5).
 *
 *   npm run backup -- run                  dump, prove the dump restores (every table, ledger chain and
 *                                          records), encrypt (AES-256-GCM), check the encrypted file
 *                                          decrypts to the same bytes, copy to the external folder if one
 *                                          is set, then delete backups past retention
 *   npm run backup -- status               local and external backups, last run, what is not configured
 *   npm run backup -- restore <file> --into <database-url>
 *                                          restore into an EMPTY database, then re-apply erasures and
 *                                          retention, and end every restored session
 *   npm run backup -- prune                delete backups past retention only
 *   npm run backup -- schedule             write a launchd job (macOS) and print a cron line; installing
 *                                          either is the operator's step
 *
 * Settings: DATABASE_URL; BACKUP_KEY or BACKUP_KEY_FILE (32 random bytes, base64; never stored with the
 * backups); BACKUP_DIR (default .backups/encrypted); BACKUP_RETENTION_DAYS (default 30);
 * BACKUP_EXTERNAL_DIR (optional: another disk or a mounted store the operator controls); PG_BIN.
 *
 * Local and external are kept apart. No external store is contracted: until BACKUP_EXTERNAL_DIR is set and
 * a copy has been verified there, status says "external: not configured", and nothing claims off-site
 * protection. A deleted account or case is not brought back by a restore: the erasure log (hashes only)
 * is re-applied, and backups older than the retention period are deleted.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { Client } from "pg";
import { backupKey, decryptFile, encryptFile, sha256File } from "./lib/backup-crypto";
import { compareRestore } from "./lib/restore-verify";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const [cmd = "status", ...rest] = process.argv.slice(2);
const dir = resolve(process.env.BACKUP_DIR ?? ".backups/encrypted");
const external = process.env.BACKUP_EXTERNAL_DIR ? resolve(process.env.BACKUP_EXTERNAL_DIR) : null;
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS ?? 30);
if (!Number.isFinite(retentionDays) || retentionDays < 1 || retentionDays > 365) throw new Error("BACKUP_RETENTION_DAYS must be 1–365");
const bin = (name: string) => (process.env.PG_BIN ? join(process.env.PG_BIN, name) : name);
const dbUrl = (base: string, name: string) => { const u = new URL(base); u.pathname = `/${name}`; return u.toString(); };
const statusFile = join(dir, "status.json");
const erasureFile = join(dir, "erasure-log.jsonl");

type Manifest = {
  file: string; createdAt: string; sha256: string; bytes: number; tables: number;
  ledgerEntries: number; ledgerHead: string | null; restoreVerified: boolean; retentionDays: number;
  external: { dir: string; verifiedAt: string } | null;
};
type Status = { lastRun: string | null; lastSuccess: string | null; lastError: string | null; lastExternalCopy: string | null };

const readStatus = (): Status => (existsSync(statusFile) ? JSON.parse(readFileSync(statusFile, "utf8")) : { lastRun: null, lastSuccess: null, lastError: null, lastExternalCopy: null });
const writeStatus = (s: Status) => writeFileSync(statusFile, JSON.stringify(s, null, 2), { mode: 0o600 });

function manifests(where: string): Manifest[] {
  if (!existsSync(where)) return [];
  return readdirSync(where).filter((f) => f.endsWith(".manifest.json")).map((f) => JSON.parse(readFileSync(join(where, f), "utf8")) as Manifest)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Merges the database's erasure log into the file (which only grows; it holds hashes, never ids). */
async function exportErasures(c: Client) {
  const have = new Set(existsSync(erasureFile) ? readFileSync(erasureFile, "utf8").split("\n").filter(Boolean) : []);
  const rows = (await c.query<{ subject_type: string; subject_hash: string; erased_at: Date }>(`select subject_type, subject_hash, erased_at from erasure_log order by erased_at`)).rows;
  const lines = [...have];
  const keys = new Set(lines.map((l) => { const j = JSON.parse(l); return `${j.t}:${j.h}`; }));
  for (const r of rows) if (!keys.has(`${r.subject_type}:${r.subject_hash}`)) lines.push(JSON.stringify({ t: r.subject_type, h: r.subject_hash, at: r.erased_at.toISOString() }));
  writeFileSync(erasureFile, lines.join("\n") + "\n", { mode: 0o600 });
  return lines.length;
}

function prune(where: string) {
  const cutoff = Date.now() - retentionDays * 86_400_000;
  let n = 0;
  for (const m of manifests(where)) {
    if (Date.parse(m.createdAt) >= cutoff) continue;
    rmSync(join(where, m.file), { force: true });
    rmSync(join(where, m.file.replace(/\.enc$/, ".manifest.json")), { force: true });
    n++;
  }
  return n;
}

async function run() {
  const key = backupKey();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const st = readStatus();
  st.lastRun = new Date().toISOString();
  writeStatus(st);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "");
  const plain = join(dir, `.tmp-${stamp}.dump`), enc = join(dir, `cscs-${stamp}.dump.enc`), back = join(dir, `.tmp-${stamp}.check`);
  const scratch = `cscs_backup_verify_${stamp.toLowerCase()}`;
  const admin = new Client({ connectionString: url });
  await admin.connect();
  try {
    execFileSync(bin("pg_dump"), ["--format=custom", "--no-owner", "--file", plain, url!], { stdio: ["ignore", "ignore", "inherit"] });
    const plainSha = await sha256File(plain);
    // 1. The dump restores and matches the source.
    await admin.query(`create database ${scratch}`);
    let report;
    try {
      execFileSync(bin("pg_restore"), ["--no-owner", "--exit-on-error", "--dbname", dbUrl(url!, scratch), plain], { stdio: ["ignore", "ignore", "inherit"] });
      report = await compareRestore(url!, dbUrl(url!, scratch));
    } finally {
      await admin.query(`drop database if exists ${scratch}`);
    }
    if (!report.ok) throw new Error(`restore check failed: ${report.diff.join("; ") || `chain ${report.chainIntact}, mismatches ${report.mismatches}`}`);
    // 2. Encrypt; the plaintext dump never stays on disk.
    await encryptFile(plain, enc, key);
    rmSync(plain, { force: true });
    // 3. The encrypted file decrypts to the same bytes.
    await decryptFile(enc, back, key);
    const backSha = await sha256File(back);
    rmSync(back, { force: true });
    if (backSha !== plainSha) throw new Error("decrypted backup differs from the dump");
    const m: Manifest = {
      file: basename(enc), createdAt: new Date().toISOString(), sha256: await sha256File(enc), bytes: statSync(enc).size,
      tables: report.tables, ledgerEntries: report.ledger.source.n, ledgerHead: report.ledger.source.h,
      restoreVerified: true, retentionDays, external: null,
    };
    await exportErasures(admin);
    // 4. External copy, verified by hash. Only a verified copy counts.
    if (external) {
      mkdirSync(external, { recursive: true, mode: 0o700 });
      copyFileSync(enc, join(external, m.file));
      if ((await sha256File(join(external, m.file))) !== m.sha256) throw new Error("external copy differs");
      copyFileSync(erasureFile, join(external, "erasure-log.jsonl"));
      m.external = { dir: external, verifiedAt: new Date().toISOString() };
      writeFileSync(join(external, m.file.replace(/\.enc$/, ".manifest.json")), JSON.stringify(m, null, 2), { mode: 0o600 });
      st.lastExternalCopy = m.external.verifiedAt;
    }
    writeFileSync(join(dir, m.file.replace(/\.enc$/, ".manifest.json")), JSON.stringify(m, null, 2), { mode: 0o600 });
    const pruned = prune(dir) + (external ? prune(external) : 0);
    st.lastSuccess = m.createdAt; st.lastError = null;
    writeStatus(st);
    console.log(`BACKUP OK ${m.file}: ${m.tables} tables, ledger ${m.ledgerEntries}, restore verified, encrypted, ${m.external ? "external copy verified" : "local only (external: not configured)"}; pruned ${pruned}`);
  } catch (e) {
    rmSync(plain, { force: true }); rmSync(back, { force: true });
    st.lastError = `${new Date().toISOString()} ${(e as Error).message}`;
    writeStatus(st);
    throw e;
  } finally {
    await admin.end();
  }
}

async function restore() {
  const file = rest[0];
  const into = rest.includes("--into") ? rest[rest.indexOf("--into") + 1] : null;
  if (!file || !into) throw new Error("usage: restore <file.dump.enc> --into <database-url>");
  const key = backupKey();
  const target = new Client({ connectionString: into });
  await target.connect();
  try {
    const n = (await target.query<{ n: number }>(`select count(*)::int n from pg_tables where schemaname = 'public'`)).rows[0].n;
    if (n > 0) throw new Error("the target database is not empty; restore only into a new, empty database");
    const tmp = join(dir, `.tmp-restore-${Date.now()}.dump`);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    try {
      await decryptFile(file, tmp, key); // fails on a wrong key or any changed byte
      execFileSync(bin("pg_restore"), ["--no-owner", "--exit-on-error", "--dbname", into, tmp], { stdio: ["ignore", "ignore", "inherit"] });
    } finally { rmSync(tmp, { force: true }); }
    const applied = await applyErasures(target);
    console.log(`RESTORED ${basename(file)}; erasures re-applied: ${applied.users} account(s), ${applied.cases} case(s); retention purge ${applied.purged} row(s); ${applied.sessions} restored session(s) ended`);
  } finally { await target.end(); }
}

/** After a restore: nothing erased since the backup comes back, nothing past retention survives, no old session works. */
async function applyErasures(c: Client) {
  const fromFile = existsSync(erasureFile) ? readFileSync(erasureFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { t: string; h: string; at: string }) : [];
  await c.query("begin");
  try {
    for (const e of fromFile) await c.query(`insert into erasure_log (subject_type, subject_hash, erased_at) values ($1,$2,$3) on conflict do nothing`, [e.t, e.h, e.at]);
    const cases = (await c.query(`delete from cases where cscs_erasure_hash('case', id) in (select subject_hash from erasure_log where subject_type = 'case')`)).rowCount ?? 0;
    const users = (await c.query(`delete from users where cscs_erasure_hash('user', id) in (select subject_hash from erasure_log where subject_type = 'user')`)).rowCount ?? 0;
    let purged = 0;
    for (const t of ["survey_responses", "issue_reports", "demo_requests"]) purged += (await c.query(`delete from ${t} where delete_after < current_date`)).rowCount ?? 0;
    purged += (await c.query(`delete from rcs_outbox`)).rowCount ?? 0; // codes and links in old messages must not be re-sent
    purged += (await c.query(`delete from rcs_email_tokens`)).rowCount ?? 0;
    const sessions = (await c.query(`delete from sessions`)).rowCount ?? 0;
    await c.query("commit");
    return { users, cases, purged, sessions };
  } catch (e) { await c.query("rollback"); throw e; }
}

function status() {
  const st = readStatus();
  const local = manifests(dir), ext = external ? manifests(external) : [];
  const keySet = Boolean(process.env.BACKUP_KEY || process.env.BACKUP_KEY_FILE);
  console.log(`local: ${dir}\n  backups ${local.length}${local.length ? `, newest ${local.at(-1)!.createdAt} (${local.at(-1)!.tables} tables, restore verified ${local.at(-1)!.restoreVerified})` : ""}`);
  console.log(`external: ${external ? `${external}\n  backups ${ext.length}${st.lastExternalCopy ? `, last verified copy ${st.lastExternalCopy}` : ", no verified copy yet"}` : "not configured (no external store is contracted; local copies are on this machine only)"}`);
  console.log(`retention ${retentionDays} days; encryption key ${keySet ? "set" : "NOT SET (run refuses)"}`);
  console.log(`last run ${st.lastRun ?? "never"}; last success ${st.lastSuccess ?? "never"}${st.lastError ? `; last error ${st.lastError}` : ""}`);
}

function schedule() {
  const cwd = process.cwd();
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.cscs.access.backup</string>
  <key>WorkingDirectory</key><string>${cwd}</string>
  <key>ProgramArguments</key><array><string>/bin/zsh</string><string>-lc</string><string>npx tsx --env-file=.env.local scripts/backup.mts run</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>15</integer></dict>
  <key>StandardOutPath</key><string>${dir}/backup.log</string>
  <key>StandardErrorPath</key><string>${dir}/backup.log</string>
</dict></plist>
`;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const p = join(dir, "com.cscs.access.backup.plist");
  writeFileSync(p, plist);
  console.log(`wrote ${p}\nTo install (operator step, macOS):\n  cp ${p} ~/Library/LaunchAgents/ && launchctl load ~/Library/LaunchAgents/com.cscs.access.backup.plist`);
  console.log(`Or cron (Linux):\n  15 3 * * * cd ${cwd} && npx tsx --env-file=.env.local scripts/backup.mts run >> ${dir}/backup.log 2>&1`);
}

if (cmd === "run") await run();
else if (cmd === "restore") await restore();
else if (cmd === "prune") console.log(`pruned ${prune(dir) + (external ? prune(external) : 0)}`);
else if (cmd === "schedule") schedule();
else status();
