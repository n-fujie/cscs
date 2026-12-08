import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { record } from "@/lib/rcs/ledger";
import {
  ACTION_RIGHT, INDUSTRY_FIXTURES, capitalReading, defaultWdtParams, disconnectionReading, fixtureFor, latestStates, lineActionProblems, selfSubstitution,
  timeReturn, wdtCompute, wdtVerdict, type ApartState, type CapitalPredicate, type LineAction, type Observation, type WdtParams,
} from "./core";
import type { IndustrySchema, LineActionSchema, ObservationSchema, TimeAccountSchema, WdtRunSchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;
type Row = Record<string, any>;

async function institutionOperating() {
  const r = await q1<{ status: string }>(`select status from cx_institutions where code = 'PRODUCTION'`);
  if (!r || r.status !== "operating") throw new ApiError(409, "institution_not_operating", "The production audit is not operating; existing records stay readable (Book VII §9).");
}

/** The twelve constructed futures A–L (§7) are present in every database. Idempotent. */
export async function ensureFixtures() {
  for (const f of INDUSTRY_FIXTURES) {
    const t = f.en;
    await q(
      `insert into pr_industries (code, scenario, name, assets, labour_dependence, capital_dependence, automation, maintenance, energy, resources,
                                  energy_limit, resource_limit, critical_dependency, intervention, defeat_test, data_kind)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'constructed') on conflict (code) do nothing`,
      [`IND-${f.scenario}`, f.scenario, t.name, t.assets, t.labour, t.capital, t.automation, t.maintenance, t.energy, t.resources,
       f.energyLimit, f.resourceLimit, t.critical, t.intervention, t.defeat]);
  }
}

export async function listIndustries() {
  await ensureFixtures();
  return q<Row>(`select i.id, i.code, i.scenario, i.name, i.critical_dependency, i.energy_limit, i.resource_limit, i.data_kind, i.created_by,
                        r.code resource_code,
                        (select count(*)::int from pr_wdt_runs w where w.industry_id = i.id) runs,
                        (select count(*)::int from pr_observations o where o.industry_id = i.id) observations
                   from pr_industries i left join cx_resources r on r.id = i.resource_id
                  order by i.scenario nulls last, i.code`);
}

async function resourceIdFor(code: string | null | undefined) {
  if (!code) return null;
  const r = await q1<{ id: string; kind: string }>(`select id, kind from cx_resources where code = $1`, [code]);
  if (!r) throw new ApiError(404, "resource_not_found");
  if (r.kind !== "production_line" && r.kind !== "facility") throw new ApiError(422, "resource_not_a_line");
  return r.id;
}

export async function createIndustry(meId: string, userId: string, p: In<typeof IndustrySchema>) {
  await institutionOperating();
  if (await q1(`select 1 from pr_industries where code = $1`, [p.code])) throw new ApiError(409, "code_taken");
  const resourceId = await resourceIdFor(p.resourceCode);
  const row = await q1<{ id: string }>(
    `insert into pr_industries (code, scenario, name, assets, labour_dependence, capital_dependence, automation, maintenance, energy, resources,
                                energy_limit, resource_limit, critical_dependency, intervention, defeat_test, resource_id, data_kind, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) returning id`,
    [p.code, p.scenario ?? null, p.name, p.assets, p.labourDependence, p.capitalDependence, p.automation, p.maintenance, p.energy, p.resources,
     p.energyLimit, p.resourceLimit, p.criticalDependency, p.intervention, p.defeatTest, resourceId, p.dataKind, meId]);
  await audit({ actorId: userId, orgId: null, action: "pr.industry.create", targetType: "pr_industry", targetId: row!.id });
  return row!;
}

/** Link (or relink) a Book VII production resource. Only the creator of a member-declared industry may do it; fixtures by anyone. */
export async function linkResource(meId: string, userId: string, id: string, resourceCode: string) {
  const ind = await industryRow(id);
  if (ind.created_by && ind.created_by !== meId) throw new ApiError(403, "only_the_declarer");
  const resourceId = await resourceIdFor(resourceCode);
  await q(`update pr_industries set resource_id = $2 where id = $1`, [id, resourceId]);
  await audit({ actorId: userId, orgId: null, action: "pr.industry.link", targetType: "pr_industry", targetId: id, detail: { resourceCode } });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function industryRow(id: string) {
  if (!UUID.test(id)) throw new ApiError(404, "industry_not_found");
  const r = await q1<Row>(`select * from pr_industries where id = $1`, [id]);
  if (!r) throw new ApiError(404, "industry_not_found");
  return r;
}

type Right = { id: string; right_kind: string; holder: string; scope: string; valid_until: Date | null; revoked_at: Date | null };

function lineState(actions: { action: string }[]): "running" | "stopped" {
  const last = [...actions].reverse().find((a) => a.action === "stop" || a.action === "resume");
  return last?.action === "stop" ? "stopped" : "running";
}

export async function industryDetail(id: string) {
  await ensureFixtures();
  const ind = await industryRow(id);
  const [runs, obs, actions, times, rights, resource] = await Promise.all([
    q<Row>(`select w.*, s.title study_title from pr_wdt_runs w left join cx_threshold_studies s on s.id = w.threshold_study_id where w.industry_id = $1 order by w.created_at desc limit 20`, [id]),
    q<Row>(`select id, family, register, disposition, evidence, interval_label, created_at from pr_observations where industry_id = $1 order by created_at`, [id]),
    q<Row>(`select id, action, holder, justification, surviving_route, created_at from pr_line_actions where industry_id = $1 order by created_at`, [id]),
    q<Row>(`select * from pr_time_accounts where industry_id = $1 order by created_at desc`, [id]),
    ind.resource_id ? q<Right>(`select id, right_kind, holder, scope, valid_until, revoked_at from cx_resource_rights where resource_id = $1 order by right_kind, created_at`, [ind.resource_id]) : Promise.resolve([] as Right[]),
    ind.resource_id ? q1<Row>(`select code, name, kind from cx_resources where id = $1`, [ind.resource_id]) : Promise.resolve(null),
  ]);
  const o = obs as unknown as Observation[];
  return {
    industry: ind,
    fixture: fixtureFor(ind.scenario) && !ind.created_by ? fixtureFor(ind.scenario)! : null,
    resource,
    rights,
    lineState: lineState(actions as { action: string }[]),
    runs,
    observations: obs,
    states: {
      evidence: latestStates(o, "evidence"), relation: latestStates(o, "relation"), formation: latestStates(o, "formation"), wdt_apart: latestStates(o, "wdt_apart"),
    },
    capital: capitalReading(latestStates(o, "capital") as Partial<Record<CapitalPredicate, ApartState>>),
    selfSubstitution: selfSubstitution(o),
    actions,
    times: times.map((t): Row & { reading: ReturnType<typeof timeReturn> } => ({
      ...t,
      reading: timeReturn({
        savedHours: Number(t.saved_hours), returnedHours: Number(t.returned_hours), reassignedHours: Number(t.reassigned_hours),
        unpaidShiftHours: Number(t.unpaid_shift_hours), recapturedHours: Number(t.recaptured_hours), incomeMaintained: t.income_maintained,
      }),
    })),
  };
}

/** A constructed WDT diagnostic. T, E and D are computed; P and WDE are read from recorded observations, never assigned here. */
export async function runWdt(meId: string, userId: string, id: string, p: In<typeof WdtRunSchema>) {
  await institutionOperating();
  await industryRow(id);
  if (p.thresholdStudyId) {
    const s = await q1<{ kind: string }>(`select kind from cx_threshold_studies where id = $1`, [p.thresholdStudyId]);
    if (!s) throw new ApiError(404, "study_not_found");
    if (s.kind !== "WDT") throw new ApiError(422, "study_not_wdt", "A WDT run can only be attached to a WDT study; RDT and CDT are different experiments.");
  }
  const params: WdtParams = { a: [p.a1, p.a2, p.a3], wage: p.wage, decay: p.decay, renewal: p.renewal, transition: p.transition };
  const computed = wdtCompute(params);
  const apart = latestStates((await q<Row>(`select family, register, disposition, created_at from pr_observations where industry_id = $1 and family = 'wdt_apart'`, [id])) as unknown as Observation[], "wdt_apart");
  const verdict = wdtVerdict(computed, apart.P, apart.WDE);
  const dF = p.dF ?? null, dG = p.dG ?? null;
  const result = { ...computed, verdict, disconnection: dF != null && dG != null ? disconnectionReading(dF, dG) : null };
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into pr_wdt_runs (industry_id, params, result, d_f, d_g, threshold_study_id, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [id, params, result, dF, dG, p.thresholdStudyId ?? null, meId]);
    await record(c, "pr_wdt_run", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "pr.wdt.run", targetType: "pr_industry", targetId: id }, c);
    return { id: rows[0].id, result };
  });
}

/** Default run for a constructed fixture (§11.2 profile, middle parameters). */
export async function runDefaultWdt(meId: string, userId: string, id: string) {
  const ind = await industryRow(id);
  const f = fixtureFor(ind.scenario);
  if (!f) throw new ApiError(422, "no_fixture");
  const d = defaultWdtParams(f);
  return runWdt(meId, userId, id, { a1: d.a[0], a2: d.a[1], a3: d.a[2], wage: d.wage, decay: d.decay, renewal: d.renewal, transition: d.transition, dF: null, dG: null, thresholdStudyId: null });
}

export async function addObservation(meId: string, userId: string, id: string, o: In<typeof ObservationSchema>) {
  await industryRow(id);
  if (o.disposition !== "unresolved" && !o.evidence) throw new ApiError(422, "evidence_required", "A warranted or contradicted observation needs its evidence; otherwise record it as unresolved.");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into pr_observations (industry_id, family, register, disposition, evidence, interval_label, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [id, o.family, o.register, o.disposition, o.evidence, o.intervalLabel, meId]).catch((e) => {
        if (e.code === "23514") throw new ApiError(422, "register_not_in_family");
        throw e;
      });
    await record(c, "pr_observation", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "pr.observation", targetType: "pr_industry", targetId: id, detail: { family: o.family, register: o.register } }, c);
    return rows[0];
  });
}

/** §9.3: every action exercises its own live right held by the acting member. Ownership confers none of them. */
export async function lineAction(me: { id: string; handle: string | null }, userId: string, id: string, a: In<typeof LineActionSchema>) {
  await institutionOperating();
  const ind = await industryRow(id);
  const problems = lineActionProblems(a);
  if (problems.length) throw new ApiError(422, problems[0]);
  if (!ind.resource_id) throw new ApiError(409, "no_resource_linked", "Link a Book VII production resource before acting on the line.");
  const needed = ACTION_RIGHT[a.action as LineAction];
  const names = me.handle ? [me.handle, `@${me.handle}`] : [];
  const right = await q1<{ id: string; holder: string }>(
    `select id, holder from cx_resource_rights where resource_id = $1 and right_kind = $2 and holder = any($3) and revoked_at is null and (valid_until is null or valid_until > now())
      order by created_at desc limit 1`, [ind.resource_id, needed, names]);
  if (!right) throw new ApiError(403, "right_missing", `This action needs a live '${needed}' right held by you.`);
  const state = lineState(await q<{ action: string }>(`select action from pr_line_actions where industry_id = $1 order by created_at`, [id]));
  if (a.action === "stop" && state === "stopped") throw new ApiError(409, "already_stopped");
  if (a.action === "resume" && state !== "stopped") throw new ApiError(409, "not_stopped");
  if ((a.action === "use" || a.action === "redistribute") && state === "stopped") throw new ApiError(409, "line_stopped");
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into pr_line_actions (industry_id, action, right_id, holder, justification, surviving_route, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [id, a.action, right.id, right.holder, a.justification, a.survivingRoute, me.id]);
    await record(c, "pr_line_action", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: `pr.line.${a.action}`, targetType: "pr_industry", targetId: id }, c);
    return rows[0];
  });
}

export async function addTimeAccount(meId: string, userId: string, id: string, t: In<typeof TimeAccountSchema>) {
  await industryRow(id);
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into pr_time_accounts (industry_id, cohort, cohort_size, period_label, saved_hours, returned_hours, reassigned_hours, unpaid_shift_hours, recaptured_hours, income_maintained, evidence, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [id, t.cohort, t.cohortSize, t.periodLabel, t.savedHours, t.returnedHours, t.reassignedHours, t.unpaidShiftHours, t.recapturedHours, t.incomeMaintained, t.evidence, meId]);
    await record(c, "pr_time_account", rows[0].id);
    await audit({ actorId: userId, orgId: null, action: "pr.time", targetType: "pr_industry", targetId: id }, c);
    return {
      id: rows[0].id,
      reading: timeReturn({ savedHours: t.savedHours, returnedHours: t.returnedHours, reassignedHours: t.reassignedHours, unpaidShiftHours: t.unpaidShiftHours, recapturedHours: t.recapturedHours, incomeMaintained: t.incomeMaintained }),
    };
  });
}

export async function listWdtStudies() {
  return q<{ id: string; title: string }>(`select id, title from cx_threshold_studies where kind = 'WDT' order by created_at desc limit 50`);
}
