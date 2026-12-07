import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { q } from "@/lib/db";

/**
 * Append-only hash chain over RCS records. Each entry commits to the record's content hash and the
 * previous entry. Changing a record later (even with direct database access) makes its live content
 * disagree with the ledger; changing the ledger breaks the chain. Neither proves who wrote a record
 * or when it was created outside this server: the chain is only as trustworthy as its first entry and
 * any copies of entry hashes kept elsewhere.
 */

export type RecordType = "evidence" | "version" | "verification" | "vote" | "proposal" | "rule_version";
export const GENESIS = "0".repeat(64);
const LOCK_KEY = 7_202_612;

export function sha256hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

function norm(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, norm((v as Record<string, unknown>)[k])]));
  }
  return v === undefined ? null : v;
}

/** Deterministic JSON: sorted keys, Dates as ISO strings. */
export function canonical(v: unknown): string {
  return JSON.stringify(norm(v));
}

export function contentHash(type: RecordType, fields: Record<string, unknown>): string {
  return sha256hex(`${type}\n${canonical(fields)}`);
}

export function entryHash(prev: string, type: RecordType, id: string, content: string, at: string, deleted: boolean): string {
  return sha256hex([prev, type, id, content, at, deleted ? "1" : "0"].join("|"));
}

/** The fields of each record type that the ledger commits to. Withdrawal and status fields are excluded on purpose. */
export const LEDGER_SQL: Record<RecordType, string> = {
  evidence: `select id::text, work_id, contribution_id, owner_id, evidence_class, kind, description, sha256, reference, acquisition_path, ts_authority, ts_value, ts_token, visibility, supersedes_id, salt, recorded_at from rcs_evidence`,
  version: `select id::text, work_id, sha256, byte_size, file_name, hash_origin, note, registered_by, registered_at from rcs_work_versions`,
  verification: `select id::text, request_id, verifier_id, outcome, method, coi_declared, coi_statement, corrects_id, created_at from rcs_verifications`,
  vote: `select proposal_id || ':' || round || ':' || voter_id as id, proposal_id, round, voter_id, choice, created_at from rcs_votes`,
  proposal: `select id::text, kind, target_code, title, proposed_body, reason, impact_assessment, proposer_id, created_at from rcs_proposals`,
  rule_version: `select id::text, code, version, title, body, proposal_id, founding, effective_from, created_at from rcs_rule_versions`,
};

function fieldsOf(row: Record<string, unknown>): Record<string, unknown> {
  const { id: _id, ...rest } = row;
  return rest;
}

/** Re-reads the record and appends its current content to the chain. Call inside the writing transaction. */
export async function record(c: PoolClient, type: RecordType, id: string): Promise<void> {
  const idCol = type === "vote" ? `proposal_id || ':' || round || ':' || voter_id` : "id::text";
  const { rows } = await c.query(`${LEDGER_SQL[type]} where ${idCol} = $1`, [id]);
  const deleted = rows.length === 0;
  const content = deleted ? "erased" : contentHash(type, fieldsOf(rows[0]));
  await c.query(`select pg_advisory_xact_lock($1)`, [LOCK_KEY]);
  const last = await c.query<{ entry_hash: string }>(`select entry_hash from rcs_ledger order by seq desc limit 1`);
  const prev = last.rows[0]?.entry_hash ?? GENESIS;
  const at = new Date().toISOString();
  await c.query(
    `insert into rcs_ledger (record_type, record_id, content_hash, prev_hash, entry_hash, at, record_deleted) values ($1,$2,$3,$4,$5,$6,$7)`,
    [type, id, content, prev, entryHash(prev, type, id, content, at, deleted), at, deleted],
  );
}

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
