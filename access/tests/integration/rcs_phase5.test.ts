import { beforeAll, describe, expect, it } from "vitest";
import { call, q, q1 } from "./helpers";
import { tx } from "@/lib/db";
import { record, verifyLedger } from "@/lib/rcs/ledger";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Industries from "@/app/api/v1/production/industries/route";
import * as IndustryOne from "@/app/api/v1/production/industries/[id]/route";
import * as Wdt from "@/app/api/v1/production/industries/[id]/wdt/route";
import * as Obs from "@/app/api/v1/production/industries/[id]/observations/route";
import * as Actions from "@/app/api/v1/production/industries/[id]/actions/route";
import * as Time from "@/app/api/v1/production/industries/[id]/time/route";
import * as Link from "@/app/api/v1/production/industries/[id]/link/route";
import * as Lab from "@/app/api/v1/production/lab/route";
import * as Resources from "@/app/api/v1/constitution/resources/route";
import * as Rights from "@/app/api/v1/constitution/resources/[id]/rights/route";
import * as Studies from "@/app/api/v1/constitution/thresholds/route";
import { STUDY_I_EXPECTED } from "@/lib/production/core";

// Book III as software rules, with fictional members and constructed industries. Nothing here is evidence
// about a real workplace or real workers; nothing decides employment or excludes anyone.
const PW = "rcs-phase5-password";
const ck: Record<string, string> = {};
const pid: Record<string, string> = {};
type Opts = NonNullable<Parameters<typeof call>[1]>;
const callM = (mod: Record<string, unknown>, opts: Opts = {}) => {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
};
const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });

async function member(handle: string) {
  const r = await callM(Signup, { body: { email: `${handle}@p5.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation: null } });
  expect(r.status).toBe(201);
  pid[handle] = r.json.profileId;
  const login = await callM(Login, { body: { email: `${handle}@p5.test`, password: PW } });
  ck[handle] = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
}

async function adopted(target: string) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_proposals (kind, target_code, title, proposed_body, reason, impact_assessment, proposer_id, status, deliberation_ends_at)
       values ('new',$1,'Fictional decision','Body','Reason','Impact',$2,'adopted', now()) returning id`, [target, pid["p5-a"]]);
    await record(c, "proposal", rows[0].id);
    return rows[0].id;
  });
}

const ind: Record<string, string> = {};
const industryBody = (code: string) => ({
  code, name: "Fictional bottling line", assets: "Two filling robots", labourDependence: "Night-shift cohort for maintenance", capitalDependence: "Leased controllers",
  automation: "Filling automated, inspection partly human", maintenance: "Vendor", energy: "Grid", resources: "Glass and caps", energyLimit: 40, resourceLimit: 500,
  criticalDependency: "Controller lease", intervention: "Local validation", defeatTest: "Line stops when the lease ends",
});

beforeAll(async () => {
  for (const h of ["p5-a", "p5-b", "p5-c"]) await member(h);
});

describe("industries and the twelve constructed futures", () => {
  it("lists A–L exactly once, however often it is read", async () => {
    await as("p5-a", Industries);
    const r = await as("p5-b", Industries);
    expect(r.status).toBe(200);
    const fixtures = r.json.industries.filter((x: { scenario: string | null; created_by: string | null }) => x.scenario && !x.created_by);
    expect(fixtures.map((x: { scenario: string }) => x.scenario)).toEqual(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"]);
    for (const x of fixtures) ind[x.scenario] = x.id;
  });
  it("a member declares a constructed industry; a real workplace is refused", async () => {
    const r = await as("p5-a", Industries, { body: industryBody("IND-BOTTLE") });
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    ind.BOTTLE = r.json.id;
    expect((await as("p5-b", Industries, { body: industryBody("IND-BOTTLE") })).json.error).toBe("code_taken");
    expect((await as("p5-a", Industries, { body: { ...industryBody("IND-REAL"), dataKind: "real" } })).status).toBe(400);
    await expect(q(`update pr_industries set data_kind = 'real' where id = $1`, [ind.BOTTLE])).rejects.toThrow(/check/);
    const d = await as("p5-c", IndustryOne, { params: { id: ind.BOTTLE } });
    expect(d.json.industry.name).toBe("Fictional bottling line");
    expect((await as("p5-c", IndustryOne, { params: { id: "not-a-uuid" } })).status).toBe(404);
  });
  it("stores no individual worker", async () => {
    const cols = await q<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns where table_name like 'pr\\_%' and column_name ~ '(profile|worker|person|employee)'`);
    expect(cols).toEqual([]);
  });
});

describe("§5 WDT runs", () => {
  it("the masked-bottleneck fixture (F) fails T although its mean passes", async () => {
    const r = await as("p5-a", Wdt, { params: { id: ind.F }, body: { default: true } });
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    expect(r.json.result.maskedBottleneck).toBe(true);
    expect(r.json.result.T).toBe(false);
    expect(r.json.result.verdict.compound).toBe("not_established");
  });
  it("T, E and D computed; the compound stays open until P is warranted by evidence; WDE is apart", async () => {
    const run1 = await as("p5-a", Wdt, { params: { id: ind.B }, body: { default: true } });
    expect([run1.json.result.T, run1.json.result.E, run1.json.result.D]).toEqual([true, true, true]);
    expect(run1.json.result.verdict.compound).toBe("open");
    expect(run1.json.result.verdict.notes).toContain("p_open");
    expect((await as("p5-b", Obs, { params: { id: ind.B }, body: { family: "wdt_apart", register: "P", disposition: "warranted", intervalLabel: "2026-Q4" } })).json.error).toBe("evidence_required");
    expect((await as("p5-b", Obs, { params: { id: ind.B }, body: { family: "wdt_apart", register: "capture", disposition: "unresolved", intervalLabel: "2026-Q4" } })).json.error).toBe("register_not_in_family");
    expect((await as("p5-b", Obs, { params: { id: ind.B }, body: { family: "wdt_apart", register: "P", disposition: "warranted", evidence: "Constructed: board minutes grant authority", intervalLabel: "2026-Q4" } })).status).toBe(201);
    const run2 = await as("p5-a", Wdt, { params: { id: ind.B }, body: { default: true } });
    expect(run2.json.result.verdict.compound).toBe("established");
    expect(run2.json.result.verdict.WDE).toBe("not_observed");
    expect(run2.json.result.verdict.notes).toContain("compound_without_wde");
  });
  it("a custom run reports the disconnection pair and attaches only to a WDT study", async () => {
    const rdt = (await as("p5-a", Studies, { body: { kind: "RDT", title: "Not a WDT", boundary: "Fictional", subject: "x", horizon: "12 months" } })).json.id;
    const wdt = (await as("p5-a", Studies, { body: { kind: "WDT", title: "Bottling cohort", boundary: "Fictional bottling line", subject: "Night-shift cohort", horizon: "12 months" } })).json.id;
    const body = { a1: 0.97, a2: 0.94, a3: 0.9, wage: 18, decay: 0.01, renewal: 0.12, transition: 2, dF: 0.1, dG: 0.7 };
    expect((await as("p5-a", Wdt, { params: { id: ind.BOTTLE }, body: { ...body, thresholdStudyId: rdt } })).json.error).toBe("study_not_wdt");
    const r = await as("p5-a", Wdt, { params: { id: ind.BOTTLE }, body: { ...body, thresholdStudyId: wdt } });
    expect(r.status).toBe(201);
    expect(r.json.result.disconnection).toBe("asymmetric_cohort");
    expect((await as("p5-a", Wdt, { params: { id: ind.BOTTLE }, body: { default: true } })).json.error).toBe("no_fixture");
  });
});

describe("registers: capital predicates and two axes", () => {
  it("records each predicate apart and reads configurations without a score", async () => {
    const o = (register: string, family: string, disposition: string) =>
      as("p5-c", Obs, { params: { id: ind.J }, body: { family, register, disposition, evidence: "Constructed §11.11 gate", intervalLabel: "6 periods" } });
    expect((await o("commodity_mediation", "capital", "contradicted")).status).toBe(201);
    await o("property_exclusion", "capital", "warranted");
    await o("contribution", "evidence", "warranted");
    const d = (await as("p5-a", IndustryOne, { params: { id: ind.J } })).json;
    expect(d.capital.configurations.nonmonetary_domination).toBe("consistent");
    expect(d.capital.configurations.automation_within_capitalism).toBe("excluded");
    expect(d.selfSubstitution.reading).toBe("participation_only");
    expect(JSON.stringify(d.capital)).not.toMatch(/score/i);
  });
});

describe("§9.3 rights over the line", () => {
  let res = "";
  it("cannot act without a linked resource; only the declarer links a declared industry", async () => {
    expect((await as("p5-a", Actions, { params: { id: ind.BOTTLE }, body: { action: "use", justification: "Run a batch" } })).json.error).toBe("no_resource_linked");
    const r = await as("p5-a", Resources, { body: { code: "LINE-BOTTLE", name: "Bottling line (constructed)", kind: "production_line", unit: "hours", physicalRef: "fiction/bottling/line-1", institutionCode: "PRODUCTION" } });
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    res = r.json.id;
    expect((await as("p5-b", Link, { params: { id: ind.BOTTLE }, body: { resourceCode: "LINE-BOTTLE" } })).json.error).toBe("only_the_declarer");
    expect((await as("p5-a", Link, { params: { id: ind.BOTTLE }, body: { resourceCode: "LINE-BOTTLE" } })).status).toBe(200);
  });
  it("owning the line allows nothing else; each action needs its own right", async () => {
    const p = await adopted("RIGHT-BOTTLE");
    expect((await as("p5-a", Rights, { params: { id: res }, body: { right: "own", holder: "@p5-a", scope: "Title", proposalId: p } })).status).toBe(201);
    expect((await as("p5-a", Actions, { params: { id: ind.BOTTLE }, body: { action: "stop", justification: "Unsafe", survivingRoute: "Line 2" } })).json.error).toBe("right_missing");
    await as("p5-a", Rights, { params: { id: res }, body: { right: "stop", holder: "@p5-a", scope: "Unsafe operation", proposalId: p } });
    await as("p5-a", Rights, { params: { id: res }, body: { right: "use", holder: "p5-b", scope: "Batches", proposalId: p } });
    expect((await as("p5-a", Actions, { params: { id: ind.BOTTLE }, body: { action: "stop", justification: "Unsafe" } })).json.error).toBe("surviving_route_missing");
    expect((await as("p5-a", Actions, { params: { id: ind.BOTTLE }, body: { action: "stop", justification: "Interlock fault", survivingRoute: "Essential supply from line 2" } })).status).toBe(201);
    expect((await as("p5-a", Actions, { params: { id: ind.BOTTLE }, body: { action: "stop", justification: "Again", survivingRoute: "Line 2" } })).json.error).toBe("already_stopped");
    expect((await as("p5-b", Actions, { params: { id: ind.BOTTLE }, body: { action: "use", justification: "Run a batch" } })).json.error).toBe("line_stopped");
    expect((await as("p5-b", Actions, { params: { id: ind.BOTTLE }, body: { action: "resume", justification: "Fixed" } })).json.error).toBe("right_missing");
    expect((await as("p5-a", Actions, { params: { id: ind.BOTTLE }, body: { action: "resume", justification: "Interlock replaced" } })).status).toBe(201);
    expect((await as("p5-b", Actions, { params: { id: ind.BOTTLE }, body: { action: "use", justification: "Run a batch" } })).status).toBe(201);
    expect((await as("p5-b", Actions, { params: { id: ind.BOTTLE }, body: { action: "repair", justification: "Swap nozzle" } })).json.error).toBe("right_missing");
    const d = (await as("p5-c", IndustryOne, { params: { id: ind.BOTTLE } })).json;
    expect(d.lineState).toBe("running");
    expect(d.actions.map((a: { action: string }) => a.action)).toEqual(["stop", "resume", "use"]);
    // The database also refuses a stop without a surviving route.
    const right = (await q1<{ id: string }>(`select id from cx_resource_rights where resource_id = $1 and right_kind = 'stop'`, [res]))!.id;
    await expect(q(`insert into pr_line_actions (industry_id, action, right_id, holder, justification) values ($1,'stop',$2,'@p5-a','x')`, [ind.BOTTLE, right])).rejects.toThrow(/check/);
  });
});

describe("time saved versus free time returned", () => {
  it("cohort aggregates only; released hours without income are not free time", async () => {
    const base = { cohort: "Night shift", periodLabel: "2026-Q4", savedHours: 400, returnedHours: 300, reassignedHours: 50, evidence: "Constructed roster totals" };
    expect((await as("p5-a", Time, { params: { id: ind.BOTTLE }, body: { ...base, cohortSize: 4, incomeMaintained: "no" } })).status).toBe(400);
    const lost = await as("p5-a", Time, { params: { id: ind.BOTTLE }, body: { ...base, cohortSize: 12, incomeMaintained: "no" } });
    expect(lost.status, JSON.stringify(lost.json)).toBe(201);
    expect(lost.json.reading.returnedFree).toBe(0);
    expect(lost.json.reading.releasedUnsupported).toBe(300);
    const kept = await as("p5-a", Time, { params: { id: ind.BOTTLE }, body: { ...base, cohortSize: 12, incomeMaintained: "yes", recapturedHours: 100, reassignedHours: null } });
    expect(kept.json.reading.returnedFree).toBe(300);
    expect(kept.json.reading.returnShare).toBe(0.5);
    expect(kept.json.reading.unaccounted).toBe(100);
    await expect(q(`insert into pr_time_accounts (industry_id, cohort, cohort_size, period_label, saved_hours, returned_hours, evidence) values ($1,'x',1,'p',1,1,'e')`, [ind.BOTTLE])).rejects.toThrow(/check/);
  });
});

describe("lab, institution status and ledger", () => {
  it("the lab reproduces Study I and the exact countermodels", async () => {
    const r = await as("p5-c", Lab);
    expect(r.json.studyOne).toEqual(STUDY_I_EXPECTED);
    expect(r.json.labour.withLabour).toEqual(["26/11", "34/11"]);
    expect(r.json.gate.totalGate).toBe(48);
  });
  it("the module's status changes only through a Book VII expiry case, not by an administrator", async () => {
    await expect(q(`update cx_institutions set status = 'run_off' where code = 'PRODUCTION'`)).rejects.toThrow(/expiry case/);
    expect((await q1<{ status: string }>(`select status from cx_institutions where code = 'PRODUCTION'`))!.status).toBe("operating");
  });
  it("every record entered the hash chain and the chain is intact", async () => {
    const n = await q1<{ n: number }>(`select count(*)::int n from rcs_ledger where record_type like 'pr\\_%'`);
    expect(n!.n).toBeGreaterThanOrEqual(10);
    const v = await verifyLedger();
    expect(v.chainIntact).toBe(true);
    expect(v.mismatches).toEqual([]);
  });
});
