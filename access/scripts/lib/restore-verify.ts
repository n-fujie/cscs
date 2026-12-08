/**
 * Restore verification shared by backup-check.mts and backup.mts: row counts of every table, the ledger
 * head, the hash chain and every ledgered record, compared between a source and a restored database.
 */
import { Client } from "pg";
import { contentHash, entryHash, fieldsOf, GENESIS, LEDGER_SQL, type RecordType } from "../../src/lib/rcs/ledger-core";

export type RestoreReport = { tables: number; diff: string[]; ledger: { source: { n: number; h: string | null }; restored: { n: number; h: string | null } }; chainIntact: boolean; records: number; mismatches: number; ok: boolean };

export async function compareRestore(srcUrl: string, dstUrl: string): Promise<RestoreReport> {
  const src = new Client({ connectionString: srcUrl }), dst = new Client({ connectionString: dstUrl });
  await src.connect(); await dst.connect();
  try {
    const tables = (await src.query<{ t: string }>(`select tablename t from pg_tables where schemaname = 'public' order by 1`)).rows.map((r) => r.t);
    const diff: string[] = [];
    for (const t of tables) {
      const a = await src.query(`select count(*)::bigint n from "${t}"`);
      const b = await dst.query(`select count(*)::bigint n from "${t}"`).catch(() => ({ rows: [{ n: "missing" }] }));
      if (a.rows[0].n !== b.rows[0].n) diff.push(`${t}: ${a.rows[0].n} → ${b.rows[0].n}`);
    }
    const head = async (c: Client) => (await c.query(`select count(*)::int n, (select entry_hash from rcs_ledger order by seq desc limit 1) h from rcs_ledger`)).rows[0];
    const hs = await head(src), hd = await head(dst);
    const v = await verifyLedger(dst);
    const ok = diff.length === 0 && hs.n === hd.n && hs.h === hd.h && v.chainIntact && v.mismatches === 0;
    return { tables: tables.length, diff, ledger: { source: hs, restored: hd }, ...v, ok };
  } finally { await src.end(); await dst.end(); }
}

export async function verifyLedger(c: Client) {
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
