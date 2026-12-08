import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import { roundInput, runRound } from "@/lib/rsrs/store";
import { assertNoPersonDecision, seriesReading, step, type SeriesSpec, type StepState } from "./dynamics";
import type { SeriesSchema, StepSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;
type SeriesRow = { id: string; code: string; problem_id: string; contributor_bearers: string[]; provider_owner: string; essential_ops: string[]; floor: number; relative: string; window_steps: number; dependence_tolerance: string; rdt_study_id: string | null; cdt_study_id: string | null };

const spec = (s: SeriesRow): SeriesSpec => ({
  contributorBearers: s.contributor_bearers, providerOwner: s.provider_owner, essentialOps: s.essential_ops, floor: s.floor,
  relative: Number(s.relative), window: s.window_steps, dependenceTolerance: Number(s.dependence_tolerance),
});

export async function createSeries(meId: string, userId: string, x: In<typeof SeriesSchema>) {
  assertNoPersonDecision(x);
  for (const [id, kind] of [[x.rdtStudyId, "RDT"], [x.cdtStudyId, "CDT"]] as const) {
    if (!id) continue;
    const st = await q1<{ kind: string }>(`select kind from cx_threshold_studies where id = $1`, [id]);
    if (!st || st.kind !== kind) throw new ApiError(422, "study_kind_mismatch", `${kind} findings go to a ${kind} study only; a pass is never copied between them.`);
  }
  return tx(async (c) => {
    const r = await c.query<{ id: string }>(
      `insert into th_series (code, problem_id, contributor_bearers, provider_owner, essential_ops, floor, relative, window_steps, dependence_tolerance, rdt_study_id, cdt_study_id, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) on conflict (code) do nothing returning id`,
      [x.code, x.problemId, x.contributorBearers, x.providerOwner, x.essentialOps, x.floor, x.relative, x.window, x.dependenceTolerance, x.rdtStudyId ?? null, x.cdtStudyId ?? null, meId]);
    if (!r.rows[0]) throw new ApiError(409, "series_code_taken");
    await audit({ actorId: userId, orgId: null, action: "th.series.create", targetType: "th_series", targetId: r.rows[0].id }, c);
    return r.rows[0];
  });
}

export async function listSeries() {
  return q(`select s.id, s.code, p.code problem, s.provider_owner, s.contributor_bearers, (select count(*)::int from th_steps t where t.series_id = s.id) steps
              from th_series s join rs_problems p on p.id = s.problem_id order by s.created_at desc`);
}

async function seriesRow(id: string) {
  const s = await q1<SeriesRow>(`select * from th_series where id = $1`, [id]);
  if (!s) throw new ApiError(404, "series_not_found");
  return s;
}

export async function seriesDetail(id: string) {
  const s = await seriesRow(id);
  const steps = await q<{ t: number; round_id: string | null; policy: string; declared: unknown; state: StepState; created_at: Date }>(`select t, round_id, policy, declared, state, created_at from th_steps where series_id = $1 order by t`, [id]);
  return { series: s, steps, reading: seriesReading(steps.map((x) => x.state)) };
}

/** One transition. With runRound, the RSRS round is executed on the same input the counterfactuals used. */
export async function addStep(meId: string, userId: string, id: string, x: In<typeof StepSchema>) {
  assertNoPersonDecision(x);
  const s = await seriesRow(id);
  const prev = (await q<{ state: StepState }>(`select state from th_steps where series_id = $1 order by t`, [id])).map((r) => r.state);
  const { policy, input } = await roundInput(s.problem_id);
  const { runRound: run, ...declared } = x;
  const state = step(prev, input, policy, spec(s), declared);
  let roundId: string | null = null;
  if (run) {
    const r = await runRound(meId, userId, s.problem_id);
    roundId = r.id;
    // The persisted round must be the base the counterfactuals compared against.
    if (r.assignments.length !== Object.keys(state.base.bundles).length) state.notes.push("round_differs_from_base_input");
  }
  return tx(async (c) => {
    const ins = await c.query<{ id: string }>(`insert into th_steps (series_id, t, round_id, policy, declared, state, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [id, state.t, roundId, policy, JSON.stringify(declared), JSON.stringify(state), meId]);
    await audit({ actorId: userId, orgId: null, action: "th.step", targetType: "th_series", targetId: id, detail: { t: state.t, rdt: state.rdt.feasibility, cdt: state.cdt.local, substitution: state.substitution } }, c);
    return { id: ins.rows[0].id, state };
  });
}

/**
 * Writes the latest step's registers as findings into the linked RDT and CDT studies, each into its own
 * study. Unresolved registers are written as unresolved; X is written as observed or not observed only.
 */
export async function publishLatest(meId: string, userId: string, id: string) {
  const s = await seriesRow(id);
  const last = await q1<{ t: number; state: StepState }>(`select t, state from th_steps where series_id = $1 order by t desc limit 1`, [id]);
  if (!last) throw new ApiError(409, "no_steps");
  if (!s.rdt_study_id && !s.cdt_study_id) throw new ApiError(409, "no_linked_study");
  const exp = `series ${s.code} step ${last.t}`;
  const ev = (reg: string) => `Matched scheduler counterfactual on the same RSRS round input (${exp}); register ${reg}. Constructed, not an estimate of real ${reg === "X" ? "exclusion" : "capacity"}.`;
  const rows: [string, string, string][] = [];
  if (s.rdt_study_id) for (const reg of ["T", "E", "I", "D", "X"] as const) rows.push([s.rdt_study_id, reg, last.state.rdt[reg]]);
  if (s.cdt_study_id) for (const reg of ["T", "D", "G", "V", "S"] as const) rows.push([s.cdt_study_id, reg, last.state.cdt[reg]]);
  return tx(async (c) => {
    const ids: string[] = [];
    for (const [study, reg, disp] of rows) {
      const r = await c.query<{ id: string }>(`insert into cx_threshold_findings (study_id, register, disposition, experiment, evidence, created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
        [study, reg, disp, exp, disp === "supported" || disp === "contradicted" ? ev(reg) : null, meId]);
      await record(c, "cx_threshold_finding", r.rows[0].id);
      ids.push(r.rows[0].id);
    }
    await audit({ actorId: userId, orgId: null, action: "th.publish", targetType: "th_series", targetId: id, detail: { findings: ids.length } }, c);
    return { findings: ids.length };
  });
}
