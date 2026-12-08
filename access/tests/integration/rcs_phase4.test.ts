import { beforeAll, describe, expect, it } from "vitest";
import { call, q, q1 } from "./helpers";
import { tx } from "@/lib/db";
import { record, verifyLedger } from "@/lib/rcs/ledger";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Problems from "@/app/api/v1/rsrs/problems/route";
import * as ProblemOne from "@/app/api/v1/rsrs/problems/[id]/route";
import * as Ops from "@/app/api/v1/rsrs/problems/[id]/operations/route";
import * as Rounds from "@/app/api/v1/rsrs/problems/[id]/rounds/route";
import * as Join from "@/app/api/v1/rsrs/problems/[id]/participation/route";
import * as Reviews from "@/app/api/v1/rsrs/problems/[id]/reviews/route";
import * as OpOne from "@/app/api/v1/rsrs/operations/[id]/route";
import * as Bearers from "@/app/api/v1/rsrs/bearers/route";
import * as Caps from "@/app/api/v1/rsrs/bearers/[id]/capabilities/route";
import * as Tests from "@/app/api/v1/rsrs/capabilities/[id]/tests/route";
import * as Part from "@/app/api/v1/rsrs/participation/[id]/route";
import * as Assign from "@/app/api/v1/rsrs/assignments/[id]/route";
import * as Events from "@/app/api/v1/rsrs/events/route";
import * as Contracts from "@/app/api/v1/rsrs/contracts/route";
import * as ContractOne from "@/app/api/v1/rsrs/contracts/[id]/route";
import * as Lab from "@/app/api/v1/rsrs/lab/route";
import * as Resources from "@/app/api/v1/constitution/resources/route";
import * as Certs from "@/app/api/v1/constitution/resources/[id]/certificates/route";

// Book V as software rules, with fictional members and synthetic bearers. Nothing here is evidence about
// real research, real bodies or real instruments; no instrument is controlled and no body is touched.
const PW = "rcs-phase4-password";
const ck: Record<string, string> = {};
const pid: Record<string, string> = {};
type Opts = NonNullable<Parameters<typeof call>[1]>;
const callM = (mod: Record<string, unknown>, opts: Opts = {}) => {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
};
const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });

async function member(handle: string) {
  const r = await callM(Signup, { body: { email: `${handle}@p4.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation: null } });
  expect(r.status).toBe(201);
  pid[handle] = r.json.profileId;
  const login = await callM(Login, { body: { email: `${handle}@p4.test`, password: PW } });
  ck[handle] = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
}

async function adopted(target: string) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_proposals (kind, target_code, title, proposed_body, reason, impact_assessment, proposer_id, status, deliberation_ends_at)
       values ('new',$1,'Fictional decision','Body','Reason','Impact',$2,'adopted', now()) returning id`, [target, pid["r4-a"]]);
    await record(c, "proposal", rows[0].id);
    return rows[0].id;
  });
}

const B: Record<string, string> = {};
const C: Record<string, string> = {};
const O: Record<string, string> = {};
let problem = "";

async function bearer(who: string, body: Record<string, unknown>) {
  const r = await as(who, Bearers, { body: { capacity: 10, costPerUnit: 1, ...body } });
  expect(r.status, JSON.stringify(r.json)).toBe(201);
  B[body.code as string] = r.json.id;
}
async function verifiedCap(claimer: string, tester: string, code: string, cap: string) {
  const r = await as(claimer, Caps, { params: { id: B[code] }, body: { cap, description: `Synthetic ${cap}` } });
  expect(r.status).toBe(201);
  C[`${code}:${cap}`] = r.json.id;
  const t = await as(tester, Tests, { params: { id: r.json.id }, body: { kind: "performance", outcome: "pass", evidence: "Synthetic calibration run" } });
  expect(t.status).toBe(201);
  expect(t.json.status).toBe("verified");
}
async function addOp(code: string, body: Record<string, unknown>) {
  const r = await as("r4-a", Ops, { params: { id: problem }, body: {
    code, title: code, patterns: ["repetition"], inputContract: "in", outputContract: "out", failureConditions: "fails if uncalibrated", duration: 2, ...body } });
  expect(r.status, JSON.stringify(r.json)).toBe(201);
  O[code] = r.json.id;
  const v = await as("r4-a", OpOne, { params: { id: r.json.id }, body: { action: "validate", validUntil: new Date(Date.now() + 864e5).toISOString(), evidence: "Contract checked" } });
  expect(v.status).toBe(200);
}
const round = async (policy?: string) => {
  const r = await as("r4-a", Rounds, { params: { id: problem }, body: policy ? { policy } : {} });
  expect(r.status, JSON.stringify(r.json)).toBe(201);
  return r.json;
};
const assignmentFor = async (op: string) => (await q1<{ id: string; status: string; bearer_ids: string[]; domains: string[] }>(
  `select id, status, bearer_ids, domains from rs_assignments where operation_id = $1 order by created_at desc limit 1`, [O[op]]))!;
const act = (who: string, id: string, body: Record<string, unknown>) => as(who, Assign, { params: { id }, body });

beforeAll(async () => {
  for (const h of ["r4-a", "r4-b", "r4-c", "r4-d"]) await member(h);
});

describe("bearers and §9 capabilities", () => {
  it("registers machine components; a person registers only themself", async () => {
    await bearer("r4-a", { code: "SEN-1", name: "Sensor 1", kind: "sensor", owner: "commons", failureDomains: ["lab-a"] });
    await bearer("r4-a", { code: "SEN-2", name: "Sensor 2", kind: "sensor", owner: "commons", failureDomains: ["lab-b"] });
    await bearer("r4-a", { code: "AI-1", name: "Inference 1", kind: "ai", owner: "vendor-p", failureDomains: ["cloud"] });
    await bearer("r4-b", { code: "HUM-B", name: "Dr r4-b", kind: "human", owner: "self", failureDomains: ["body-b"], costPerUnit: 2 });
    expect((await q1(`select profile_id from rs_bearers where id = $1`, [B["HUM-B"]]))!.profile_id).toBe(pid["r4-b"]);
    const again = await as("r4-b", Bearers, { body: { code: "HUM-B2", name: "x", kind: "human", owner: "self", capacity: 1, costPerUnit: 1 } });
    expect(again.status).toBe(409);
    // The database refuses a human bearer created by anyone but the person.
    await expect(q(`insert into rs_bearers (code, name, kind, owner, capacity, cost_per_unit, profile_id, created_by) values ('HUM-X','x','human','x',1,1,$1,$2)`, [pid["r4-d"], pid["r4-a"]])).rejects.toThrow();
  });

  it("capabilities need an independent test; self-tests are refused", async () => {
    const r = await as("r4-a", Caps, { params: { id: B["SEN-1"] }, body: { cap: "sensor", description: "Synthetic sensing" } });
    expect(r.json.status).toBe("proposed");
    const self = await as("r4-a", Tests, { params: { id: r.json.id }, body: { kind: "performance", outcome: "pass", evidence: "mine" } });
    expect(self.status).toBe(403);
    const ok = await as("r4-c", Tests, { params: { id: r.json.id }, body: { kind: "performance", outcome: "pass", evidence: "Independent synthetic run" } });
    expect(ok.json.status).toBe("verified");
    await verifiedCap("r4-a", "r4-c", "SEN-2", "sensor");
    await verifiedCap("r4-a", "r4-c", "AI-1", "inference");
  });

  it("only the person proposes a capability for their body; the bearer cannot test it", async () => {
    expect((await as("r4-a", Caps, { params: { id: B["HUM-B"] }, body: { cap: "design", description: "x" } })).status).toBe(403);
    const r = await as("r4-b", Caps, { params: { id: B["HUM-B"] }, body: { cap: "design", description: "Experimental design (synthetic)" } });
    expect((await as("r4-b", Tests, { params: { id: r.json.id }, body: { kind: "performance", outcome: "pass", evidence: "x" } })).status).toBe(403);
    expect((await as("r4-c", Tests, { params: { id: r.json.id }, body: { kind: "performance", outcome: "pass", evidence: "Reviewed design" } })).json.status).toBe("verified");
  });

  it("augmentation stays unverified without retention and transfer; the database refuses a shortcut", async () => {
    const r = await as("r4-b", Caps, { params: { id: B["HUM-B"] }, body: { cap: "alien_sense", claimKind: "augmentation", description: "Proposed sensory interface (fictional)" } });
    const t = await as("r4-c", Tests, { params: { id: r.json.id }, body: { kind: "performance", outcome: "pass", evidence: "Synthetic" } });
    expect(t.json.status).toBe("testing");
    expect(t.json.missing).toEqual(["retention", "transfer"]);
    await expect(q(`update rs_capabilities set status = 'verified' where id = $1`, [r.json.id])).rejects.toThrow(/rs_capability_unverified/);
  });
});

describe("§4 allocation cycle", () => {
  it("declares a bounded problem and a dependency graph", async () => {
    const r = await as("r4-a", Problems, { body: {
      code: "PRB-1", title: "Synthetic assay panel", question: "Does the synthetic contrast replicate?", budget: 60,
      intervalStart: new Date().toISOString(), intervalEnd: new Date(Date.now() + 30 * 864e5).toISOString(), authority: "Fictional lab collective" } });
    expect(r.status).toBe(201);
    problem = r.json.id;
    await addOp("DES", { caps: ["design"] });
    await addOp("AS", { caps: ["sensor", "inference"], dependsOn: ["DES"] });
    await addOp("REP", { caps: ["sensor", "inference"], dependsOn: ["DES"], replicates: "AS" });
    await addOp("SYN", { caps: ["synthesis"], dependsOn: ["AS", "REP"] });
    const bad = await as("r4-a", Ops, { params: { id: problem }, body: { code: "LOOP", title: "x", patterns: ["repetition"], inputContract: "i", outputContract: "o", failureConditions: "f", caps: ["x"], duration: 1, dependsOn: ["NOPE"] } });
    expect(bad.status).toBe(422);
  });

  it("a person who has not joined is not assigned; unmet demand shows the binding constraint", async () => {
    const r = await round();
    expect(r.assignments).toHaveLength(0);
    expect(r.unmet.find((u: any) => u.code === "DES").reasons).toEqual(["consent_absent"]);
    expect(r.unmet.find((u: any) => u.code === "SYN").reasons).toEqual(["dependency_unmet"]);
  });

  it("join → allocate → consent → reserve → start → independent verification", async () => {
    expect((await as("r4-a", Join, { params: { id: problem }, body: { bearerId: B["HUM-B"] } })).status).toBe(403);
    expect((await as("r4-b", Join, { params: { id: problem }, body: { bearerId: B["HUM-B"] } })).status).toBe(201);
    const r = await round();
    expect(r.assignments).toHaveLength(1);
    const a = await assignmentFor("DES");
    expect((await act("r4-a", a.id, { action: "start" })).status).toBe(409);
    expect((await act("r4-a", a.id, { action: "reserve" })).status).toBe(409);
    expect((await act("r4-a", a.id, { action: "consent" })).status).toBe(403);
    expect((await act("r4-b", a.id, { action: "consent" })).status).toBe(200);
    expect((await act("r4-a", a.id, { action: "reserve" })).status).toBe(200);
    expect((await act("r4-b", a.id, { action: "start" })).status).toBe(200);
    expect((await act("r4-b", a.id, { action: "submit", note: "Design document (synthetic)" })).status).toBe(200);
    expect((await act("r4-b", a.id, { action: "verify_pass" })).status).toBe(403);
    expect((await act("r4-c", a.id, { action: "verify_pass", note: "Checked" })).status).toBe(200);
    expect((await q1(`select status from rs_operations where id = $1`, [O["DES"]]))!.status).toBe("completed");
  });

  it("a replicate sharing a failure domain is refused; with a disjoint bundle it is placed", async () => {
    const r = await round();
    expect(r.assignments).toHaveLength(1);
    expect(r.unmet.find((u: any) => u.code === "REP").reasons).toContain("independence_violated");
    await bearer("r4-a", { code: "AI-2", name: "Inference 2", kind: "ai", owner: "commons", failureDomains: ["edge"] });
    await verifiedCap("r4-a", "r4-c", "AI-2", "inference");
    const r2 = await round();
    expect(r2.assignments).toHaveLength(1);
    const [x, y] = [await assignmentFor("AS"), await assignmentFor("REP")];
    expect(x.domains.filter((d) => y.domains.includes(d))).toEqual([]);
  });

  it("the round compares all policies by vector, with exact-reference regret", async () => {
    const r = await round();
    expect(r.comparison.results).toHaveLength(4);
    expect(r.comparison.results.every((x: any) => !("score" in x.metrics))).toBe(true);
  });

  it("an operation with live dependants cannot be retired", async () => {
    const r = await as("r4-a", OpOne, { params: { id: O["DES"] }, body: { action: "retire", residualFunctions: "Archive only", reason: "Done" } });
    expect(r.status).toBe(409);
    expect(r.json.error).toBe("retire_live_dependants");
  });
});

describe("§12.11 refusal, exit, appeal, re-entry", () => {
  it("refusal withdraws open work without penalty; appeal needs someone else with authority", async () => {
    await addOp("DES2", { caps: ["design"] });
    await round();
    const a = await assignmentFor("DES2");
    expect(a.status).toBe("proposed");
    const part = (await q1<{ id: string }>(`select id from rs_participation where problem_id = $1 and bearer_id = $2`, [problem, B["HUM-B"]]))!.id;
    expect((await as("r4-a", Part, { params: { id: part }, body: { action: "refuse", reason: "x" } })).status).toBe(403);
    expect((await as("r4-b", Part, { params: { id: part }, body: { action: "refuse", reason: "Resting" } })).json.state).toBe("refused");
    expect((await assignmentFor("DES2")).status).toBe("withdrawn");
    expect((await q1(`select status from rs_operations where id = $1`, [O["DES2"]]))!.status).toBe("validated");
    const r = await round();
    expect(r.unmet.find((u: any) => u.code === "DES2").reasons).toEqual(["consent_absent"]);
    await as("r4-b", Part, { params: { id: part }, body: { action: "exit", reason: "Leaving the project" } });
    await as("r4-b", Part, { params: { id: part }, body: { action: "appeal", reason: "Ask to return" } });
    expect((await as("r4-b", Part, { params: { id: part }, body: { action: "resolve", reason: "x" } })).json.error).toBe("appellant_cannot_resolve");
    expect((await as("r4-c", Part, { params: { id: part }, body: { action: "resolve", reason: "x" } })).json.error).toBe("no_authority_stays_pending");
    expect((await as("r4-a", Part, { params: { id: part }, body: { action: "resolve", reason: "Eligible again" } })).json.state).toBe("eligible");
    expect((await as("r4-b", Part, { params: { id: part }, body: { action: "reenter", reason: "Back" } })).json.state).toBe("active");
    // No score, rank or rating column exists anywhere in RSRS.
    const cols = await q(`select table_name, column_name from information_schema.columns where table_name like 'rs\\_%' and (column_name ilike '%score%' or column_name ilike '%rank%' or column_name ilike '%rating%')`);
    expect(cols).toEqual([]);
  });
});

describe("§9, §13 hazards and Book VII capacity", () => {
  it("instrument control needs an adopted approval; reservation draws on certified capacity", async () => {
    const res = await as("r4-a", Resources, { body: { code: "RS-ROBOT", name: "Synthetic robot arm", kind: "instrument", unit: "hour", physicalRef: "synthetic:p4:robot", institutionCode: "RSRS" } });
    expect(res.status).toBe(201);
    await as("r4-a", Certs, { params: { id: res.json.id }, body: { periodStart: new Date(Date.now() - 36e5).toISOString(), periodEnd: new Date(Date.now() + 864e5).toISOString(), available: 3, verifiedBy: "Fictional technician", method: "Synthetic log", staleAfter: new Date(Date.now() + 864e5).toISOString() } });
    await bearer("r4-a", { code: "ROBOT-1", name: "Robot 1", kind: "robot", owner: "commons", failureDomains: ["bay-1"], resourceCode: "RS-ROBOT" });
    await verifiedCap("r4-a", "r4-c", "ROBOT-1", "pipetting");
    await addOp("INST", { caps: ["pipetting"], hazard: "instrument_control" });
    await addOp("INST2", { caps: ["pipetting"], hazard: "instrument_control" });
    await round();
    const a1 = await assignmentFor("INST"), a2 = await assignmentFor("INST2");
    expect((await act("r4-a", a1.id, { action: "reserve" })).status).toBe(200);
    const over = await act("r4-a", a2.id, { action: "reserve" });
    expect(over.status).toBe(409);
    expect((await q1<{ n: number }>(`select count(*)::int n from cx_commitments where idempotency_key like $1`, [`rs:${a2.id}:%`]))!.n).toBe(0);
    const noApproval = await act("r4-a", a1.id, { action: "start" });
    expect(noApproval.json.error).toBe("approval_required");
    await expect(q(`update rs_assignments set status = 'running' where id = $1`, [a1.id])).rejects.toThrow(/rs_approval_required/);
    const wrong = await adopted("MANDATE-X");
    expect((await act("r4-a", a1.id, { action: "start", approvalProposalId: wrong })).status).toBe(422);
    const ok = await adopted("RSRS-APPROVAL-1");
    expect((await act("r4-a", a1.id, { action: "start", approvalProposalId: ok })).status).toBe(200);
  });

  it("a real bodily intervention cannot be registered at all", async () => {
    await expect(q(`insert into rs_operations (problem_id, code, title, patterns, input_contract, output_contract, failure_conditions, caps, duration, hazard, data_kind)
                    values ($1,'BODY','x','{augmentation}','i','o','f','{x}',1,'body_intervention','real')`, [problem])).rejects.toThrow();
  });

  it("the database refuses a completion verified by its own starter", async () => {
    const a = await assignmentFor("INST");
    await expect(q(`update rs_assignments set status = 'completed', verified_by = started_by where id = $1`, [a.id])).rejects.toThrow(/rs_verification_not_independent/);
  });
});

describe("§8, §11 redistribution records", () => {
  it("each kind needs its own fields; exclusion is a separate observation", async () => {
    const bad = await as("r4-a", Events, { body: { kind: "substitution", problemId: problem, fields: { operation: "AS" }, evidence: "x" } });
    expect(bad.status).toBe(422);
    const ok = await as("r4-a", Events, { body: { kind: "exclusion", problemId: problem, fields: { bearer: "fictional H0", accessEnded: "lab access", decidedBy: "fictional employer" }, evidence: "Fictional case file" } });
    expect(ok.status).toBe(201);
    expect((await as("r4-a", Events)).json.events.length).toBe(1);
  });
});

describe("§12.7, §12.13 standards and successor evaluators", () => {
  it("adoption needs cross-version tests, an independent witnessed probe, the floors and a collective decision", async () => {
    const k = await as("r4-a", Contracts, { body: { code: "RS-STD", policy: "replication_first", criteria: "Independent replication first", evidence: "Synthetic matched workloads", affected: "All ready operations", resourceConsequences: "More sensor time", trialDays: 7 } });
    expect(k.status).toBe(201);
    const id = k.json.id;
    const adopt = async () => as("r4-a", ContractOne, { params: { id }, body: { action: "adopt", proposalId: await adopted("RSRS-STANDARD-1") } });
    expect((await adopt()).status).toBe(409);
    await as("r4-a", ContractOne, { params: { id }, body: { action: "cross_version", workload: "PRB-1 ready batch", incumbent: { backlog: 3, verified: 2, rightsViolations: 0 }, successor: { backlog: 3, verified: 3, rightsViolations: 0 } } });
    const probe = { action: "probe", witness: "r4-c", witnessed: true, requestRecognised: true, challengeChangedSelection: false, recordAvailable: true, note: "Sandbox challenge" };
    expect((await as("r4-a", ContractOne, { params: { id }, body: probe })).status).toBe(403);
    expect((await as("r4-c", ContractOne, { params: { id }, body: probe })).json.verdict).toBe("power_loss");
    await as("r4-a", ContractOne, { params: { id }, body: { action: "floors", floors: ["refusal_route", "appeal_route", "independent_replication", "basic_provision_untouched"], lostCapacities: "None found" } });
    // Stand-in for waiting seven days: shorten the trial directly. The ledger must notice this edit.
    const original = (await q1<{ t: Date }>(`select trial_until t from rs_contracts where id = $1`, [id]))!.t;
    await q(`update rs_contracts set trial_until = now() - interval '1 minute' where id = $1`, [id]);
    expect((await verifyLedger()).mismatches).toEqual([{ type: "rs_contract", id, reason: "content_changed" }]);
    const blocked = await adopt();
    expect(blocked.json.error).toBe("probe_power_loss");
    await as("r4-c", ContractOne, { params: { id }, body: { ...probe, challengeChangedSelection: true, recordAvailable: false } });
    expect((await adopt()).json.status).toBe("adopted");
    await q(`update rs_contracts set trial_until = $2 where id = $1`, [id, original]);
    await q(`update rs_problems set contract_code = 'RS-STD' where id = $1`, [problem]);
    const r = await round();
    expect(r.policy).toBe("replication_first");
  });
});

describe("§4 review, §12 lab, ledger", () => {
  it("a review finding the allocation unjustified stops new rounds", async () => {
    expect((await as("r4-a", Reviews, { params: { id: problem }, body: { justified: "no", reasons: "Replication coverage fell below the floor" } })).status).toBe(201);
    expect((await as("r4-a", Rounds, { params: { id: problem }, body: {} })).status).toBe(409);
    const d = await as("r4-b", ProblemOne, { params: { id: problem } });
    expect(d.json.problem.status).toBe("reviewing");
    expect(d.json.reviews[0].unmet).toBeGreaterThanOrEqual(0);
  });

  it("the lab reproduces Table 2 and reports greedy regret", async () => {
    const r = await as("r4-d", Lab);
    expect(r.json.accounting.records).toBe(192);
    expect(r.json.benchmark.positiveRegret).toBeGreaterThan(0);
    expect(r.json.dataKind).toBe("synthetic");
  });

  it("the ledger is intact once the test's direct edit is undone", async () => {
    const v = await verifyLedger();
    expect(v.chainIntact).toBe(true);
    expect(v.mismatches).toEqual([]);
  });
});
