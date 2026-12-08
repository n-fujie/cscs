import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import { completeness, contentProblems, diffVersions, type ScheduleKind } from "./core";
import type { CorrectionSchema, DocumentSchema } from "./validation";

type Row = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (c: Record<string, string>) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v !== ""));

/** Documents are visible to their owner only: a case audit can contain a person's circumstances. */
async function owned(meId: string, id: string) {
  if (!UUID.test(id)) throw new ApiError(404, "document_not_found");
  const d = await q1<Row>(`select * from sch_documents where id = $1 and owner_id = $2`, [id, meId]);
  if (!d) throw new ApiError(404, "document_not_found");
  return d;
}

export async function listDocuments(meId: string) {
  return q<Row>(`select d.id, d.code, d.kind, d.title, d.data_kind, d.created_at, max(v.version)::int as version, max(v.created_at) as updated_at
                   from sch_documents d join sch_versions v on v.document_id = d.id where d.owner_id = $1 group by d.id order by d.created_at desc`, [meId]);
}

export async function createDocument(meId: string, userId: string, p: z.infer<typeof DocumentSchema>) {
  const problems = contentProblems(p.kind, p.content);
  if (problems.length) throw new ApiError(422, "unknown_field", undefined, { problems });
  if (await q1(`select 1 from sch_documents where code = $1`, [p.code])) throw new ApiError(409, "code_taken");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(`insert into sch_documents (code, kind, title, data_kind, owner_id) values ($1,$2,$3,$4,$5) returning id`, [p.code, p.kind, p.title, p.dataKind, meId]);
    const v = await c.query<{ id: string }>(`insert into sch_versions (document_id, version, content, created_by) values ($1, 1, $2, $3) returning id`, [rows[0].id, clean(p.content), meId]);
    await record(c, "sch_version", v.rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "schedule.create", targetType: "sch_document", targetId: rows[0].id, detail: { kind: p.kind } }, c);
    return rows[0];
  });
}

export async function documentDetail(meId: string, id: string) {
  const d = await owned(meId, id);
  const versions = await q<Row>(`select id, version, content, reason, created_at from sch_versions where document_id = $1 order by version`, [id]);
  const latest = versions[versions.length - 1];
  return {
    document: d, current: latest, completeness: completeness(d.kind as ScheduleKind, latest.content),
    history: versions.map((v, i) => ({ version: v.version, reason: v.reason, created_at: v.created_at, changes: i === 0 ? [] : diffVersions(versions[i - 1].content, v.content) })),
    versions,
  };
}

export async function correctDocument(meId: string, userId: string, id: string, p: z.infer<typeof CorrectionSchema>) {
  const d = await owned(meId, id);
  const problems = contentProblems(d.kind, p.content);
  if (problems.length) throw new ApiError(422, "unknown_field", undefined, { problems });
  return tx(async (c) => {
    await c.query(`select id from sch_documents where id = $1 for update`, [id]);
    const { rows: [last] } = await c.query<{ version: number; content: Record<string, string> }>(`select version, content from sch_versions where document_id = $1 order by version desc limit 1`, [id]);
    const next = clean(p.content);
    if (!diffVersions(last.content, next).length) throw new ApiError(422, "no_change");
    const v = await c.query<{ id: string; version: number }>(`insert into sch_versions (document_id, version, content, reason, created_by) values ($1,$2,$3,$4,$5) returning id, version`, [id, last.version + 1, next, p.reason, meId]);
    await record(c, "sch_version", v.rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "schedule.correct", targetType: "sch_document", targetId: id, detail: { version: v.rows[0].version } }, c);
    return v.rows[0];
  });
}
