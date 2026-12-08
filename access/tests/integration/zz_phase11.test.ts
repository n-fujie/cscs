import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import http from "node:http";
import { call, q } from "./helpers";
import { verifyLedger } from "@/lib/rcs/ledger";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Agents from "@/app/api/v1/iros/agents/route";
import * as Succs from "@/app/api/v1/iros/successions/route";
import * as SuccOne from "@/app/api/v1/iros/successions/[id]/route";
import * as SuccPart from "@/app/api/v1/iros/successions/[id]/[part]/route";
import * as Prots from "@/app/api/v1/iros/protections/route";
import * as ProtOne from "@/app/api/v1/iros/protections/[id]/route";
import * as Problems from "@/app/api/v1/rsrs/problems/route";
import * as Ops from "@/app/api/v1/rsrs/problems/[id]/operations/route";
import * as Join from "@/app/api/v1/rsrs/problems/[id]/participation/route";
import * as OpOne from "@/app/api/v1/rsrs/operations/[id]/route";
import * as Bearers from "@/app/api/v1/rsrs/bearers/route";
import * as Caps from "@/app/api/v1/rsrs/bearers/[id]/capabilities/route";
import * as CapTests from "@/app/api/v1/rsrs/capabilities/[id]/tests/route";
import * as Studies from "@/app/api/v1/constitution/thresholds/route";
import * as Series from "@/app/api/v1/thresholds/series/route";
import * as SeriesOne from "@/app/api/v1/thresholds/series/[id]/route";
import * as SeriesAct from "@/app/api/v1/thresholds/series/[id]/[action]/route";
import * as QaInvs from "@/app/api/v1/atlas/investigations/route";
import * as QaOne from "@/app/api/v1/atlas/investigations/[id]/route";
import * as QaRel from "@/app/api/v1/atlas/investigations/[id]/relations/route";
import * as QaSub from "@/app/api/v1/atlas/investigations/[id]/substrates/route";
import * as Sch from "@/app/api/v1/schedules/route";
import * as Assist from "@/app/api/v1/rcs/ai-assist/route";
import * as Models from "@/app/api/v1/rcs/ai-assist/models/route";
import * as ModelOne from "@/app/api/v1/rcs/ai-assist/models/[id]/route";
import { groundOutput } from "@/lib/ai/local";
import * as SchOne from "@/app/api/v1/schedules/[id]/route";

// Phase 11 with fictional members and constructed records.
const PW = "rcs-phase11-password";
const ck: Record<string, string> = {};
type Opts = NonNullable<Parameters<typeof call>[1]>;
const callM = (mod: Record<string, unknown>, opts: Opts = {}) => {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
};
export const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });

async function member(handle: string) {
  const r = await callM(Signup, { body: { email: `${handle}@p11.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation: null } });
  expect(r.status).toBe(201);
  const login = await callM(Login, { body: { email: `${handle}@p11.test`, password: PW } });
  ck[handle] = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
}

beforeAll(async () => {
  for (const h of ["p11-a", "p11-b"]) await member(h);
});

describe("Book VII §5 — IROS, responsibility and succession", () => {
  let sid = "";
  const part = (p: string, body: unknown) => as("p11-a", SuccPart, { params: { id: sid, part: p }, body });

  it("keeps predecessor, successor and both evaluators as separate agents", async () => {
    for (const [code, label, kind] of [["H-LAB-OLD", "Old lab procedure", "composite"], ["H-LAB-NEW", "Successor lab", "composite"], ["EVAL-1", "Inherited evaluator", "evaluator_procedure"], ["EVAL-2", "Successor evaluator", "evaluator_procedure"]]) {
      expect((await as("p11-a", Agents, { body: { code, label, kind } })).status).toBe(201);
    }
    expect((await as("p11-a", Agents, { body: { code: "X-1", label: "x", kind: "human", score: 3 } })).status).toBe(400); // no score field exists
    const r = await as("p11-a", Succs, { body: { code: "SUC-1", kind: "evaluator", predecessor: "H-LAB-OLD", successor: "H-LAB-NEW", predecessorEvaluator: "EVAL-1", successorEvaluator: "EVAL-2", scope: "Calibration review", ruleVersion: "R-3" } });
    expect(r.status).toBe(201);
    sid = r.json.id;
    expect((await as("p11-a", Succs, { body: { code: "SUC-2", kind: "evaluator", predecessor: "H-LAB-OLD", successor: "H-LAB-NEW", scope: "x", ruleVersion: "R" } })).status).toBe(422);
  });

  it("refuses to complete before handoff, and refuses completion while the gate is blocked", async () => {
    expect((await part("advance", { to: "completed" })).status).toBe(409);
    expect((await part("advance", { to: "handoff" })).status).toBe(200);
    const blocked = await part("advance", { to: "completed" });
    expect(blocked.status).toBe(409);
    expect(blocked.json.blockers).toEqual(expect.arrayContaining(["held_out_challenge_before_not_tested", "criteria_change_not_recorded", "mheg_normative_authority_not_met", "operational_shapes_not_dispositioned"]));
  });

  it("records inherited and non-inherited shapes as separate records with their own evidence", async () => {
    expect((await part("shapes", { shape: "Independent replication on a second sensor", ms: "MS5", disposition: "inherited", evidence: "Replay log R-12" })).status).toBe(201);
    expect((await part("shapes", { shape: "Manual stop by the calibration technician", disposition: "not_inherited" })).status).toBe(422); // reason required
    expect((await part("shapes", { shape: "Manual stop by the calibration technician", disposition: "not_inherited", reason: "Successor has no reverse actuator" })).status).toBe(201);
  });

  it("an old pass never transfers to the new criterion", async () => {
    expect((await part("criteria", { oldCriterion: "Official score ≥ 0.9", newCriterion: "Held-out release test", reason: "Inherited score selects away refusal", coverageGaps: "none found", oldPassTransfers: true })).status).toBe(422);
    expect((await part("criteria", { oldCriterion: "Official score ≥ 0.9", newCriterion: "Held-out release test", reason: "Inherited score selects away refusal", coverageGaps: "Night-shift claims not covered" })).status).toBe(201);
  });

  it("keeps the record of a past relation apart from present capacity and authority", async () => {
    // expired relation must keep its record and cannot hold present capacity
    expect((await part("responsibility", { relation: "causal_contribution", holder: "Former technician", phase: "after", disposition: "expired", recordPreserved: false, currentCapacity: "absent", authority: "absent", reason: "Left the institution" })).status).toBe(422);
    expect((await part("responsibility", { relation: "causal_contribution", holder: "Former technician", phase: "after", disposition: "expired", currentCapacity: "absent", authority: "absent", reason: "Left the institution; procedure still enters the successor" })).status).toBe(201);
    expect((await part("responsibility", { relation: "remedy", holder: "Successor lab steward", phase: "after", disposition: "new", currentCapacity: "present", authority: "present", evidence: "Mandate M-4" })).status).toBe(201);
    const d = await as("p11-a", SuccOne, { params: { id: sid } });
    const causal = d.json.responsibilityReading.find((r: { relation: string }) => r.relation === "causal_contribution");
    expect(causal.recordPreserved).toBe(true);
    expect(causal.currentHolders).toEqual([]);
    expect(causal.recordWithoutCapacity).toBe(true);
    const liability = d.json.responsibilityReading.find((r: { relation: string }) => r.relation === "legal_liability");
    expect(liability.records).toBe(0); // never inferred from causal contribution
  });

  it("support at both endpoints is not continuous support", async () => {
    for (const cap of ["receive_claim", "adjudicate", "fund_remedy", "enact"]) {
      expect((await part("capacities", { phase: "before", capacity: cap, holder: "Old board", status: "available", evidence: "Charter" })).status).toBe(201);
      expect((await part("capacities", { phase: "after", capacity: cap, holder: "New board", status: "available", evidence: "Charter v2" })).status).toBe(201);
    }
    let d = await as("p11-a", SuccOne, { params: { id: sid } });
    expect(d.json.continuity.every((c: { verdict: string }) => c.verdict === "endpoints_only_not_continuous")).toBe(true);
    expect((await part("capacities", { phase: "during", capacity: "receive_claim", holder: "Interim desk", status: "available", evidence: "Rota" })).status).toBe(201);
    d = await as("p11-a", SuccOne, { params: { id: sid } });
    expect(d.json.continuity.find((c: { capacity: string }) => c.capacity === "receive_claim").verdict).toBe("continuous");
  });

  it("MHEG: speed or inherited-score accuracy is not a ground for equivalence", async () => {
    expect((await part("equivalence", { condition: "competence_evidence", status: "met", ground: "It is faster and more accurate on inherited score" })).status).toBe(422);
    for (const c of ["normative_authority", "effective_contestation", "competence_evidence", "timely_material_remedy"]) {
      expect((await part("equivalence", { condition: c, status: "met", ground: `Independent review ${c}` })).status).toBe(201);
    }
  });

  it("completes only after held-out challenges pass before and after; the old evaluator then expires, records stay", async () => {
    expect((await part("challenges", { phase: "before", kind: "held_out_challenge", outcome: "pass", description: "Refusal signal recognised", evidence: "Test T-1" })).status).toBe(201);
    expect((await part("challenges", { phase: "after", kind: "held_out_challenge", outcome: "fail", description: "Refusal signal not recognised", evidence: "Test T-2" })).status).toBe(201);
    let r = await part("advance", { to: "completed" });
    expect(r.status).toBe(409);
    expect(r.json.blockers).toContain("held_out_challenge_after_failed");
    // An earlier failure stays on record; a later failure still blocks. The gate looks at all after-tests.
    expect((await part("individuation", { signal: "Collective refusal of three gripper lineages", jointOperation: "Shared release actuator" })).status).toBe(201);
    expect((await part("declines", { body: "Gripper lineage 7", alternativeRoute: "Remains under the old evaluator's manual review" })).status).toBe(201);
    const d = await as("p11-a", SuccOne, { params: { id: sid } });
    expect(d.json.gate.notes).toContain("individuation_investigation_open");
    expect(d.json.gate.adoptable).toBe(false);
  });

  it("a new succession whose after-test passes can complete, and expires the old evaluator without deleting it", async () => {
    await as("p11-a", Agents, { body: { code: "EVAL-3", label: "Third evaluator", kind: "evaluator_procedure" } });
    const s2 = (await as("p11-a", Succs, { body: { code: "SUC-3", kind: "evaluator", predecessor: "H-LAB-OLD", successor: "H-LAB-NEW", predecessorEvaluator: "EVAL-1", successorEvaluator: "EVAL-3", scope: "Calibration review", ruleVersion: "R-4" } })).json.id;
    const p = (x: string, body: unknown) => as("p11-b", SuccPart, { params: { id: s2, part: x }, body });
    await p("advance", { to: "handoff" });
    await p("shapes", { shape: "Independent replication", disposition: "inherited", evidence: "Replay" });
    await p("criteria", { oldCriterion: "Score", newCriterion: "Release test", reason: "r", coverageGaps: "none found" });
    await p("responsibility", { relation: "remedy", holder: "Steward", phase: "after", disposition: "inherited", currentCapacity: "present", authority: "present", evidence: "Mandate" });
    for (const ph of ["before", "during", "after"]) for (const cap of ["receive_claim", "adjudicate", "fund_remedy", "enact"]) await p("capacities", { phase: ph, capacity: cap, holder: "Board", status: "available", evidence: "Charter" });
    for (const ph of ["before", "after"]) await p("challenges", { phase: ph, kind: "held_out_challenge", outcome: "pass", description: "Refusal recognised", evidence: "Test" });
    for (const c of ["normative_authority", "effective_contestation", "competence_evidence", "timely_material_remedy"]) await p("equivalence", { condition: c, status: "met", ground: "Independent review" });
    const r = await p("advance", { to: "completed" });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const ev = await q<{ code: string; expired_at: Date | null }>(`select code, expired_at from ir_agents where code in ('EVAL-1','EVAL-3')`);
    expect(ev.find((e) => e.code === "EVAL-1")!.expired_at).not.toBeNull();
    expect(ev.find((e) => e.code === "EVAL-3")!.expired_at).toBeNull();
    // records of the completed succession remain and cannot be added to
    expect((await p("shapes", { shape: "late", disposition: "unresolved" })).status).toBe(409);
    expect((await q(`select 1 from ir_shapes where succession_id = $1`, [s2])).length).toBe(1);
  });

  it("an IROS needs a demonstrated contribution under a comparison contract; failure alone is not resistance; a bearer change expires it", async () => {
    const base = {
      mechanism: "interlock", resistanceMode: "passive_protection", targetOperation: "Deletion of an outstanding guarantee", actorCapability: "Single administrator",
      permittedIntervention: "Two-person reviewed correction", referenceChallenge: "Independent reviewer R", timeSupport: "Until obligation discharged", resourceCost: "2 staff hours",
      outcome: "Deletion blocked", fallback: "Paper register", restorationTest: "Restore from replica", correctionPath: "Reviewed amendment by board", bearer: "Ledger v1", regime: "Single-admin regime",
    };
    expect((await as("p11-a", Prots, { body: { ...base, code: "P-0", correctionPath: "" } })).status).toBe(400);
    expect((await as("p11-a", Prots, { body: { ...base, code: "P-1", interventionFailed: true } })).status).toBe(201);
    expect((await as("p11-a", Prots, { body: { ...base, code: "P-2", interventionFailed: true, comparisonContract: "Matched replay without the interlock", intervenerHadRoute: "false" } })).status).toBe(201);
    expect((await as("p11-a", Prots, { body: { ...base, code: "P-3", comparisonContract: "Matched replay without the interlock", intervenerHadRoute: "true", contribution: "supported", contributionEvidence: "Replay R-7 deletes without interlock" } })).status).toBe(201);
    const list = (await as("p11-a", Prots)).json.protections as { code: string; id: string; finding: { status: string; reasons: string[] } }[];
    const f = (c: string) => list.find((x) => x.code === c)!;
    expect(f("P-1").finding.status).toBe("unresolved");
    expect(f("P-1").finding.reasons).toContain("no_qualified_comparison_contract");
    expect(f("P-2").finding.status).toBe("route_missing");
    expect(f("P-3").finding.status).toBe("established");
    const chk = await as("p11-a", ProtOne, { params: { id: f("P-3").id }, body: { bearer: "Ledger v2 (new storage)", regime: "Single-admin regime" } });
    expect(chk.json).toEqual({ expired: true, reason: "material_bearer_changed" });
  });

  it("the ledger still verifies with the new record types", async () => {
    const v = await verifyLedger();
    expect(v.chainIntact).toBe(true);
    expect(v.mismatches).toEqual([]);
    expect((await q(`select 1 from rcs_ledger where record_type like 'ir_%'`)).length).toBeGreaterThan(10);
  });
});

describe("Phase 11 §2 — RDT · CDT · RSRS rounds as state transitions", () => {
  const B: Record<string, string> = {};
  let problem = "", series = "";
  it("sets up a constructed RSRS problem with a researcher, a provider robot and a commons instrument", async () => {
    const p = await as("p11-a", Problems, { body: { code: "PRB-TH", title: "Constructed assay panel", question: "Does the assay hold without the researcher?", budget: 100,
      intervalStart: new Date().toISOString(), intervalEnd: new Date(Date.now() + 30 * 864e5).toISOString(), authority: "Fictional lab collective" } });
    expect(p.status, JSON.stringify(p.json)).toBe(201);
    problem = p.json.id;
    for (const [who, body] of [["p11-b", { code: "HUM-TH", name: "Researcher (fictional)", kind: "human", owner: "self", costPerUnit: 1 }],
      ["p11-a", { code: "ROB-P", name: "Provider robot", kind: "robot", owner: "ProviderCo", costPerUnit: 3 }],
      ["p11-a", { code: "INS-C", name: "Commons instrument", kind: "instrument", owner: "commons", costPerUnit: 1 }]] as const) {
      const r = await as(who, Bearers, { body: { capacity: 10, ...body } });
      expect(r.status, JSON.stringify(r.json)).toBe(201);
      B[body.code] = r.json.id;
    }
    for (const [claimer, tester, code, cap] of [["p11-b", "p11-a", "HUM-TH", "assay"], ["p11-a", "p11-b", "ROB-P", "assay"], ["p11-a", "p11-b", "INS-C", "design"]] as const) {
      const c = await as(claimer, Caps, { params: { id: B[code] }, body: { cap, description: `Synthetic ${cap}` } });
      expect(c.status).toBe(201);
      expect((await as(tester, CapTests, { params: { id: c.json.id }, body: { kind: "performance", outcome: "pass", evidence: "Synthetic run" } })).json.status).toBe("verified");
    }
    for (const [code, caps] of [["ASSAY", ["assay"]], ["DESIGN", ["design"]]] as const) {
      const o = await as("p11-a", Ops, { params: { id: problem }, body: { code, title: code, patterns: ["repetition"], inputContract: "in", outputContract: "out", failureConditions: "f", duration: 1, caps } });
      expect(o.status, JSON.stringify(o.json)).toBe(201);
      await as("p11-a", OpOne, { params: { id: o.json.id }, body: { action: "validate", validUntil: new Date(Date.now() + 864e5).toISOString(), evidence: "Contract checked" } });
    }
    expect((await as("p11-b", Join, { params: { id: problem }, body: { bearerId: B["HUM-TH"] } })).status).toBe(201);
  });

  it("links an RDT study and a CDT study, never one to the other's slot, and refuses person fields", async () => {
    const study = async (kind: string) => (await as("p11-a", Studies, { body: { kind, title: `${kind} constructed`, boundary: "PRB-TH lab", subject: "Assay operation", horizon: "3 rounds" } })).json.id;
    const rdt = await study("RDT"), cdt = await study("CDT");
    expect((await as("p11-a", Series, { body: { code: "TH-BAD", problemId: problem, contributorBearers: ["HUM-TH"], providerOwner: "ProviderCo", rdtStudyId: cdt } })).status).toBe(422);
    expect((await as("p11-a", Series, { body: { code: "TH-BAD2", problemId: problem, contributorBearers: ["HUM-TH"], providerOwner: "ProviderCo", employmentDecision: "dismiss" } })).status).toBe(400);
    const r = await as("p11-a", Series, { body: { code: "TH-1", problemId: problem, contributorBearers: "HUM-TH", providerOwner: "ProviderCo", essentialOps: "ASSAY", window: 2, rdtStudyId: rdt, cdtStudyId: cdt } });
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    series = r.json.id;
  });

  it("each step re-runs the round input with the researcher and with the provider withdrawn", async () => {
    const declared = { E: true, I: true, basicProvisionFunded: true, reserveAboveFloor: true, repairRoute: true, appealCompleted: true, bindingAmendment: false, consequentialChange: true, privateReturnVeto: false };
    const s0 = await as("p11-a", SeriesAct, { params: { id: series, action: "steps" }, body: declared });
    expect(s0.status, JSON.stringify(s0.json)).toBe(201);
    // This scheduler already routes the assay through the provider's robot (human time costs more), so withdrawing
    // the researcher leaves capital dependence where it was. The other two directions are covered in the unit tests.
    expect(s0.json.state.base.dependence).toBe(1);
    expect(s0.json.state.substitution, JSON.stringify(s0.json.state)).toBe("leaves_capital_dependence_unchanged");
    expect(s0.json.state.rdt.T).toBe("supported");      // the provider robot keeps the assay
    expect(s0.json.state.cdt.T).toBe("supported");      // the researcher keeps it without the provider
    expect(s0.json.state.cdt.G).toBe("contradicted");   // no binding amendment
    expect(s0.json.state.rdt.X).toBe("not_observed");
    expect((await as("p11-a", SeriesAct, { params: { id: series, action: "steps" }, body: { ...declared, person: "H0", } })).status).toBe(400);
    const s1 = await as("p11-a", SeriesAct, { params: { id: series, action: "steps" }, body: { ...declared, runRound: true } });
    expect(s1.status, JSON.stringify(s1.json)).toBe(201);
    expect(s1.json.state.rdt.feasibility).toBe("supported");
    expect(s1.json.state.cdt.local).toBe("contradicted");
    expect(s1.json.state.notes).toContain("rdt_reached_without_cdt");
    const d = await as("p11-a", SeriesOne, { params: { id: series } });
    expect(d.json.steps).toHaveLength(2);
    expect(d.json.steps[1].round_id).toBeTruthy();
    expect(d.json.reading.capitalDependence.byStep).toEqual([1, 1]);
    expect(d.json.reading.rdtWithoutCdt).toBe(1);
  });

  it("publishes the latest registers into each study separately; X only as observed / not observed", async () => {
    const r = await as("p11-a", SeriesAct, { params: { id: series, action: "publish" } , body: {} });
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    expect(r.json.findings).toBe(10);
    const f = await q<{ kind: string; register: string; disposition: string }>(`select s.kind, f.register, f.disposition from cx_threshold_findings f join cx_threshold_studies s on s.id = f.study_id where f.experiment like 'series TH-1%' order by s.kind, f.register`);
    expect(f.filter((x) => x.kind === "RDT").map((x) => x.register).sort()).toEqual(["D", "E", "I", "T", "X"]);
    expect(f.find((x) => x.kind === "RDT" && x.register === "X")!.disposition).toBe("not_observed");
    expect(f.filter((x) => x.kind === "CDT").map((x) => x.register).sort()).toEqual(["D", "G", "S", "T", "V"]);
    // no table links any of this to a person or an employment decision
    const cols = await q<{ column_name: string }>(`select column_name from information_schema.columns where table_name in ('th_series','th_steps')`);
    expect(cols.map((c) => c.column_name).filter((c) => /person|employ|exclu|score|rank/.test(c))).toEqual([]);
  });
});

describe("Phase 11 §4 — MSOI relations, Five-S and substrates", () => {
  let qid = "";
  it("records typed relations between shapes and refuses inference across the physical/institutional gap", async () => {
    const r = await as("p11-a", QaInvs, { body: { code: "QA-P11", targetService: "Remote assay", technologyContrast: "classical vs simulated quantum", task: "8-item search", intervalLabel: "cycles 1-12", boundary: "constructed", quantumExecution: "classical_simulation" } });
    expect(r.status).toBe(201); qid = r.json.id;
    const rel = (b: Record<string, unknown>) => as("p11-a", QaRel, { params: { id: qid }, body: b });
    expect((await rel({ fromShape: "gate error", fromMs: ["MS3"], toShape: "service quote", toMs: ["MS6"], kind: "causal_contribution" })).status).toBe(201);
    const noWarrant = await rel({ fromShape: "gate error", fromMs: ["MS3"], toShape: "quote", toMs: ["MS6"], kind: "causal_contribution", status: "supported" });
    expect(noWarrant.status).toBe(422);
    expect(noWarrant.json.problems).toEqual(expect.arrayContaining(["coupling_record_required", "change_test_required", "rival_explanation_required", "sensitivity_required"]));
    expect((await rel({ fromShape: "spin state", fromMs: ["MS0"], toShape: "admission rule", toMs: ["MS7"], kind: "normative_qualification" })).json.error).toBe("social_rule_not_deducible_from_microphysical_state");
    expect((await rel({ fromShape: "contract", fromMs: ["MS7"], toShape: "circuit", toMs: ["MS3"], kind: "constitution" })).json.error).toBe("contract_does_not_constitute_physical_operation");
    const ok = await rel({ fromShape: "quote", fromMs: ["MS6"], toShape: "admission decision", toMs: ["MS7"], kind: "institutional_execution", status: "supported",
      coupling: "quote enters the admissibility rule R-3", changeTest: "quote raised by 20%: request refused", rival: "reviewer shortage", addressDomain: "service API logs",
      s_sensitivity: "detects refusals at quote ≥ ceiling", s_scale: "MS6/MS7", clock_decision: "T3", losses: ["temporal"] });
    expect(ok.status).toBe(201);
    const mars = await rel({ fromShape: "relay", fromMs: ["MS10"], toShape: "local repair", toMs: ["MS9"], kind: "signal_transmission" });
    expect(mars.json.hypothetical).toBe(true);
    expect((await rel({ fromShape: "x", fromMs: ["MS3"], toShape: "y", toMs: ["MS4"], kind: "constitution", score: 1 })).status).toBe(400);
    const d = await as("p11-a", QaOne, { params: { id: qid } });
    expect(d.json.relations).toHaveLength(3);
    expect(d.json.chain).toBe("unresolved"); // one unresolved link leaves the chain unresolved
    expect(d.json.relations.find((x: { to_shape: string }) => x.to_shape === "admission decision").five_s).toEqual({ scale: "MS6/MS7", sensitivity: "detects refusals at quote ≥ ceiling" });
  });

  it("compares substrates only under the same interval and disturbances and never labels a simulation as a quantum run", async () => {
    const run = (b: Record<string, unknown>) => as("p11-a", QaSub, { params: { id: qid }, body: { feature: "C20", task: "8-item search", interval: "cycles 1-12", disturbances: "λ=0.05", ...b } });
    expect((await run({ substrate: "quantum", execution: "classical_simulation", outcome: "retained", evidence: "density-matrix calculation" })).status).toBe(201);
    expect((await run({ substrate: "classical", execution: "software_circuit", outcome: "retained", evidence: "exhaustive comparator" })).status).toBe(201);
    expect((await run({ substrate: "neuromorphic", execution: "software_circuit", outcome: "transformed", evidence: "integrate-and-fire bank; oracle access differs" })).status).toBe(201);
    expect((await run({ substrate: "biological", execution: "not_executed" })).status).toBe(201);
    expect((await run({ substrate: "quantum", execution: "hardware_reported", outcome: "retained", evidence: "x" })).json.error).toBe("device_evidence_required");
    expect((await run({ substrate: "biological", execution: "hardware_reported", outcome: "retained", evidence: "x", deviceEvidence: "culture" })).json.error).toBe("ethics_reference_required");
    expect((await run({ substrate: "quantum", execution: "not_executed", outcome: "retained", evidence: "x" })).json.error).toBe("not_executed_must_stay_unresolved");
    expect((await run({ substrate: "classical", execution: "software_circuit", outcome: "expired", evidence: "x" })).json.error).toBe("previous_positive_required");
    expect((await run({ substrate: "classical", execution: "software_circuit", outcome: "retained", evidence: "x", disturbances: "λ=0.30" })).status).toBe(201);
    const d = await as("p11-a", QaOne, { params: { id: qid } });
    const g = d.json.substrates[0];
    expect(g.bySubstrate.quantum.executions).toEqual(["classical simulation of quantum"]);
    expect(g.bySubstrate.neuromorphic.executions[0]).toMatch(/not neuromorphic hardware/);
    expect(g.bySubstrate.biological.outcomes).toEqual(["unresolved"]);
    expect(g.quantumHardware).toBe(false);
    expect(g.incomparable).toEqual([{ substrate: "classical", interval: "cycles 1-12", disturbances: "λ=0.30" }]);
    // append-only
    await expect(q(`update qa_substrate_runs set outcome = 'expired' where investigation_id = $1`, [qid])).rejects.toThrow(/append-only/);
    expect((await verifyLedger()).chainIntact).toBe(true);
  });
});

describe("Phase 11 §6 — Book I Schedules A and B", () => {
  let aid = "";
  it("stores Schedule A drafts with no binding, signature or person-score field", async () => {
    const r = await as("p11-a", Sch, { body: { code: "SCH-A-1", kind: "A", title: "Lease hold terms (constructed)", content: { "opportunity.resource": "Unit 4B lease", "guarantee.per_case_cap": "¥210,000", "data.purpose": "" } } });
    expect(r.status).toBe(201); aid = r.json.id;
    expect((await as("p11-a", Sch, { body: { code: "SCH-A-2", kind: "A", title: "x", content: { "opportunity.credit_score": "700" } } })).json.error).toBe("unknown_field");
    expect((await as("p11-a", Sch, { body: { code: "SCH-A-3", kind: "A", title: "x", signed: true } })).status).toBe(400);
    const cols = await q<{ column_name: string }>(`select column_name from information_schema.columns where table_name in ('sch_documents','sch_versions')`);
    expect(cols.map((c) => c.column_name).filter((c) => /sign|binding|execut|score|rank|employ/.test(c))).toEqual([]);
    const d = await as("p11-a", SchOne, { params: { id: aid } });
    expect(d.json.current.content).toEqual({ "opportunity.resource": "Unit 4B lease", "guarantee.per_case_cap": "¥210,000" }); // blank = not stated
    expect(d.json.completeness.find((c: { section: string }) => c.section === "data").stated).toBe(0);
  });
  it("corrects by adding a version with a reason and keeps the history; other members cannot see it", async () => {
    expect((await as("p11-a", SchOne, { params: { id: aid }, body: { content: { "opportunity.resource": "Unit 4C lease" } } })).status).toBe(400); // reason required
    const c = await as("p11-a", SchOne, { params: { id: aid }, body: { content: { "opportunity.resource": "Unit 4C lease", "guarantee.per_case_cap": "¥210,000" }, reason: "Unit number corrected" } });
    expect(c.json.version).toBe(2);
    expect((await as("p11-a", SchOne, { params: { id: aid }, body: { content: { "opportunity.resource": "Unit 4C lease", "guarantee.per_case_cap": "¥210,000" }, reason: "again" } })).json.error).toBe("no_change");
    const d = await as("p11-a", SchOne, { params: { id: aid } });
    expect(d.json.versions).toHaveLength(2);
    expect(d.json.history[1].changes).toEqual([{ field: "opportunity.resource", before: "Unit 4B lease", after: "Unit 4C lease" }]);
    expect((await as("p11-b", SchOne, { params: { id: aid } })).status).toBe(404);
    await expect(q(`update sch_versions set content = '{}'::jsonb where document_id = $1`, [aid])).rejects.toThrow(/append-only/);
  });
  it("records a Schedule B case audit in its seven steps", async () => {
    const r = await as("p11-b", Sch, { body: { code: "SCH-B-1", kind: "B", title: "Missed hold (fictional)", dataKind: "fictional", content: { "event.event": "Hold lapsed at 17:00", "final_state.replacement_or_restoration": "equivalent replacement, not restoration" } } });
    expect(r.status).toBe(201);
    const d = await as("p11-b", SchOne, { params: { id: r.json.id } });
    expect(d.json.completeness).toHaveLength(7);
    expect((await as("p11-b", Sch)).json.documents.map((x: { code: string }) => x.code)).toEqual(["SCH-B-1"]);
    expect((await verifyLedger()).chainIntact).toBe(true);
  });
});

describe("Phase 11 §8 — local AI models as IROS agents", () => {
  let server: http.Server, port = 0, reply: unknown = {};
  const MATERIAL = "The cryostat runs on a leased compressor. Repair needs the vendor's calibration key, held by the lessor.";
  beforeAll(async () => {
    server = http.createServer((req, res) => { req.resume(); req.on("end", () => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] })); }); });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    port = (server.address() as { port: number }).port;
    vi.stubEnv("LOCAL_AI_URL", `http://127.0.0.1:${port}/v1`);
  });
  afterAll(async () => { vi.unstubAllEnvs(); await new Promise((r) => server.close(r)); });

  it("extracts operational-shape candidates, keeping only exact quotes and MS0–MS10 addresses", () => {
    const g = groundOutput("shape_candidates", { shapes: [
      { shape: "compressor lease", ms: ["MS4", "MS7", "MS99"], dependency: "lessor", quote: "The cryostat runs on a leased compressor." },
      { shape: "invented", ms: ["MS2"], quote: "not in the material" },
    ] }, { task: "shape_candidates", text: MATERIAL });
    expect(g.dropped).toBe(1);
    expect((g.output as { shapes: { ms: string[] }[] }).shapes[0].ms).toEqual(["MS4", "MS7"]);
  });

  it("refuses an unregistered or expired model, and a changed model needs its own registration", async () => {
    vi.stubEnv("LOCAL_AI_MODEL", "lab-model-a");
    reply = { shapes: [{ shape: "calibration key", ms: ["MS3"], dependency: "lessor", quote: "Repair needs the vendor's calibration key, held by the lessor." }] };
    expect((await as("p11-a", Assist, { body: { task: "shape_candidates", text: MATERIAL } })).json.error).toBe("ai_model_not_registered");
    const a = await as("p11-a", Models, { body: { name: "lab-model-a", digest: "sha256:aaa" } });
    expect(a.status).toBe(201);
    expect(a.json.agent).toMatch(/^AI-/);
    const ok = await as("p11-a", Assist, { body: { task: "shape_candidates", text: MATERIAL } });
    expect(ok.status).toBe(201);
    expect(ok.json.status).toBe("unverified"); // inference, never a verified fact
    const agent = await q<{ kind: string }>(`select kind from ir_agents where code = $1`, [a.json.agent]);
    expect(agent[0].kind).toBe("ai_model");
    const row = await q<{ model_id: string }>(`select model_id from ai_suggestions where id = $1`, [ok.json.id]);
    expect(row[0].model_id).toBe(a.json.id);
    // Model change: a different name is a different model.
    vi.stubEnv("LOCAL_AI_MODEL", "lab-model-b");
    expect((await as("p11-a", Assist, { body: { task: "shape_candidates", text: MATERIAL } })).json.error).toBe("ai_model_not_registered");
    const b = await as("p11-a", Models, { body: { name: "lab-model-b" } });
    // The migration is an IROS ai_model succession between the two agents (evaluators required).
    for (const [code, label] of [["EVAL-AI-1", "Held-out set v1"], ["EVAL-AI-2", "Held-out set v2"]]) await as("p11-a", Agents, { body: { code, label, kind: "evaluator_procedure" } });
    const suc = await as("p11-a", Succs, { body: { code: "SUC-AI-1", kind: "ai_model", predecessor: a.json.agent, successor: b.json.agent, predecessorEvaluator: "EVAL-AI-1", successorEvaluator: "EVAL-AI-2", scope: "Shape-candidate extraction", ruleVersion: "AI-R1" } });
    expect(suc.status).toBe(201);
    // Expiry: the old model is refused from then on; its earlier suggestions stay readable.
    expect((await as("p11-a", ModelOne, { params: { id: a.json.id }, body: { action: "expire", reason: "replaced; licence ended" } })).status).toBe(200);
    vi.stubEnv("LOCAL_AI_MODEL", "lab-model-a");
    expect((await as("p11-a", Assist, { body: { task: "shape_candidates", text: MATERIAL } })).json.error).toBe("ai_model_expired");
    const list = await as("p11-a", Assist);
    expect(list.json.suggestions[0].model_expired_at).toBeTruthy();
  });
});
