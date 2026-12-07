import "server-only";
import { q } from "@/lib/db";
import { contentHash, entryHash, fieldsOf, GENESIS, LEDGER_SQL, type RecordType } from "./ledger-core";

export * from "./ledger-core";

/**
 * Append-only hash chain over RCS records. Each entry commits to the record's content hash and the
 * previous entry. Changing a record later (even with direct database access) makes its live content
 * disagree with the ledger; changing the ledger breaks the chain. Neither proves who wrote a record
 * or when it was created outside this server: the chain is only as trustworthy as its first entry and
 * any copies of entry hashes kept elsewhere.
 */

export type LedgerReport = {
  entries: number;
  chainIntact: boolean;
  brokenAtSeq: number | null;
  recordsChecked: number;
  mismatches: { type: RecordType; id: string; reason: "content_changed" | "not_in_ledger" | "erased_but_present" }[];
  head: string;
  checkedAt: string;
};

/** Walks the whole chain and compares every live record with its latest ledger entry. */
export async function verifyLedger(scope?: { type: RecordType; ids: string[] }): Promise<LedgerReport> {
  const entries = await q<{ seq: string; record_type: RecordType; record_id: string; content_hash: string; prev_hash: string; entry_hash: string; at: Date; record_deleted: boolean }>(
    `select seq, record_type, record_id, content_hash, prev_hash, entry_hash, at, record_deleted from rcs_ledger order by seq`,
  );
  let prev = GENESIS;
  let brokenAtSeq: number | null = null;
  const latest = new Map<string, { content: string; deleted: boolean }>();
  for (const e of entries) {
    const expected = entryHash(prev, e.record_type, e.record_id, e.content_hash, e.at.toISOString(), e.record_deleted);
    if (brokenAtSeq === null && (e.prev_hash !== prev || e.entry_hash !== expected)) brokenAtSeq = Number(e.seq);
    prev = e.entry_hash;
    latest.set(`${e.record_type}:${e.record_id}`, { content: e.content_hash, deleted: e.record_deleted });
  }
  const mismatches: LedgerReport["mismatches"] = [];
  let recordsChecked = 0;
  const types = scope ? [scope.type] : (Object.keys(LEDGER_SQL) as RecordType[]);
  for (const type of types) {
    const idCol = type === "vote" ? `proposal_id || ':' || round || ':' || voter_id` : "id::text";
    const rows = scope ? await q(`${LEDGER_SQL[type]} where ${idCol} = any($1)`, [scope.ids]) : await q(LEDGER_SQL[type]);
    for (const row of rows) {
      recordsChecked++;
      const id = String(row.id);
      const l = latest.get(`${type}:${id}`);
      if (!l) mismatches.push({ type, id, reason: "not_in_ledger" });
      else if (l.deleted) mismatches.push({ type, id, reason: "erased_but_present" });
      else if (l.content !== contentHash(type, fieldsOf(row))) mismatches.push({ type, id, reason: "content_changed" });
    }
  }
  return { entries: entries.length, chainIntact: brokenAtSeq === null, brokenAtSeq, recordsChecked, mismatches, head: prev, checkedAt: new Date().toISOString() };
}
