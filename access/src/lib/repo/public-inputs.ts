import "server-only";
import type { z } from "zod";
import { q, q1 } from "@/lib/db";
import { sha256 } from "@/lib/auth/password";
import { ApiError } from "@/lib/http";
import type { DemoRequestSchema, ReportSchema, SurveySchema } from "@/lib/validation";

/** Minimum group size before any survey total is shown. */
export const K_MIN = 5;

// The dedupe hash is salted per purpose so the same device token cannot link a survey
// answer to a governance report.
const dedupe = (purpose: string, token: string) => sha256(`${purpose}:${token}`);

export async function submitSurvey(s: z.infer<typeof SurveySchema>): Promise<void> {
  const r = await q(
    `insert into survey_responses (dedupe_hash, answers) values ($1, $2) on conflict (dedupe_hash) do nothing returning id`,
    [dedupe("survey", s.token), JSON.stringify(s.answers)],
  );
  if (!r.length) throw new ApiError(409, "duplicate");
}

export async function submitReport(r: z.infer<typeof ReportSchema>): Promise<void> {
  const rows = await q(
    `insert into issue_reports (dedupe_hash, kind, area, body) values ($1,$2,$3,$4) on conflict (dedupe_hash) do nothing returning id`,
    [dedupe("report", r.token), r.kind, r.area, r.body],
  );
  if (!rows.length) throw new ApiError(409, "duplicate");
}

export async function submitDemoRequest(d: z.infer<typeof DemoRequestSchema>): Promise<void> {
  const rows = await q(
    `insert into demo_requests (dedupe_hash, org_name, org_type, contact_name, contact_email, message, consent_at)
     values ($1,$2,$3,$4,$5,$6, now()) on conflict (dedupe_hash) do nothing returning id`,
    [dedupe("demo", d.token), d.orgName, d.orgType, d.contactName, d.contactEmail, d.message],
  );
  if (!rows.length) throw new ApiError(409, "duplicate");
}

/** Public counts only — report texts are never published. */
export async function reportCounts(): Promise<Record<string, number>> {
  const rows = await q<{ kind: string; n: string }>(`select kind, count(*) n from issue_reports where data_kind = 'real' group by kind`);
  return Object.fromEntries(rows.map((r) => [r.kind, Number(r.n)]));
}

export type SurveyAggregate =
  | { n: number; suppressed: true }
  | { n: number; suppressed: false; dist: Record<string, number[]> };

/** Per-answer counts. Any single cell under K_MIN is shown as null so small groups stay hidden. */
export async function surveyAggregate(): Promise<SurveyAggregate> {
  const total = await q1<{ n: string }>(`select count(*) n from survey_responses where data_kind = 'real'`);
  const n = Number(total?.n ?? 0);
  if (n < K_MIN) return { n, suppressed: true };
  const sizes: Record<string, number> = { refusalCount: 4, reasonGiven: 3, outcome: 5, unnecessaryDocs: 3, factors: 8 };
  const dist: Record<string, number[]> = {};
  for (const [key, size] of Object.entries(sizes)) {
    const rows =
      key === "factors"
        ? await q<{ v: number; n: string }>(`select (jsonb_array_elements(answers->'factors'))::int v, count(*) n from survey_responses where data_kind='real' group by 1`)
        : await q<{ v: number; n: string }>(`select (answers->>$1)::int v, count(*) n from survey_responses where data_kind='real' group by 1`, [key]);
    const arr = Array.from({ length: size }, () => 0);
    for (const r of rows) if (r.v >= 0 && r.v < size) arr[r.v] = Number(r.n);
    dist[key] = arr.map((x) => (x < K_MIN ? -1 : x));
  }
  return { n, suppressed: false, dist };
}

export async function listDemoRequests() {
  return q(`select id, created_at, org_name, org_type, contact_name, contact_email, message from demo_requests order by created_at desc limit 200`);
}

export async function listReports() {
  return q(`select id, created_on, kind, area, body from issue_reports order by created_on desc limit 200`);
}

/** Deletes rows past their retention date. Run daily (see docs/DEPLOY.md). */
export async function purgeExpired(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of ["survey_responses", "issue_reports", "demo_requests"]) {
    const r = await q(`delete from ${t} where delete_after < current_date returning 1`);
    out[t] = r.length;
  }
  const s = await q(`delete from sessions where expires_at < now() returning 1`);
  out.sessions = s.length;
  const a = await q(`delete from audit_logs where at < now() - interval '2 years' returning 1`);
  out.audit_logs = a.length;
  // Message bodies may carry a code or link: gone after seven days, delivered or not.
  const o = await q(`delete from rcs_outbox where created_at < now() - interval '7 days' returning 1`);
  out.rcs_outbox = o.length;
  const t = await q(`delete from rcs_email_tokens where expires_at < now() - interval '7 days' returning 1`);
  out.rcs_email_tokens = t.length;
  return out;
}
