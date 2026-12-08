import { describe, expect, it } from "vitest";
import {
  accountingModel, assignmentNext, benchmark, capabilityStatus, compare, contractAdoptionProblems, coverBundles, EVENT_KINDS, EVENT_RULES, eventProblems,
  exactReference, needsApproval, pareto, participationNext, PATTERN_TABLE, PATTERNS, probeVerdict, readyOps, retirementProblems, schedule,
  type SBearer, type SOp,
} from "@/lib/rsrs/core";

const op = (id: string, caps: string[], extra: Partial<SOp> = {}): SOp => ({
  id, code: id, caps, duration: 2, dependsOn: [], replicates: null, hazard: "none", patterns: ["repetition"], exploratory: false, status: "validated", evidenceValid: true, ...extra,
});
const bearer = (id: string, kind: SBearer["kind"], caps: [string, "verified" | "proposed" | "expired"][], extra: Partial<SBearer> = {}): SBearer => ({
  id, code: id, kind, owner: `${id}-owner`, failureDomains: [`${id}-dom`], capacity: 10, costPerUnit: kind === "human" ? 2 : 1, consenting: true,
  caps: caps.map(([cap, status]) => ({ cap, status })), ...extra,
});

describe("§5 taxonomy", () => {
  it("has the nine patterns of Table 1 with their validation", () => {
    expect(PATTERNS).toHaveLength(9);
    expect(PATTERN_TABLE.augmentation.validation).toBe("Consent, retention, transfer");
    expect(PATTERN_TABLE.governance.validation).toBe("Effective appeal and revision");
  });
});

describe("§7 allocation: precedence, capability, consent, independence", () => {
  const design = op("D", ["design"], { status: "completed" });
  const assay = op("A", ["sensor", "inference"], { dependsOn: ["D"] });
  const rep = op("R", ["sensor", "inference"], { dependsOn: ["D"], replicates: "A" });
  const synth = op("S", ["synthesis"], { dependsOn: ["A", "R"] });

  it("only the ready batch is scheduled; downstream waits for validated upstream results", () => {
    const { ready, blocked } = readyOps([design, assay, rep, synth]);
    expect(ready.map((o) => o.id)).toEqual(["A", "R"]);
    expect(blocked).toEqual([{ op: "S", reasons: ["dependency_unmet"] }]);
  });

  it("bundles are minimal covers of the required components", () => {
    const bs = [bearer("SEN", "sensor", [["sensor", "verified"]]), bearer("AI", "ai", [["inference", "verified"]]), bearer("BOTH", "composite", [["sensor", "verified"], ["inference", "verified"]])];
    const b = coverBundles(assay, bs, (x, c) => x.caps.some((y) => y.cap === c && y.status === "verified"));
    expect(b.map((s) => s.map((x) => x.id).sort().join("+")).sort()).toEqual(["AI+SEN", "BOTH"]);
  });

  it("a replicate must use disjoint failure domains, and unknown domains leave independence unestablished", () => {
    const shared = { failureDomains: ["ref-lab"] };
    const bs = [
      bearer("S1", "sensor", [["sensor", "verified"]], shared), bearer("S2", "sensor", [["sensor", "verified"]], shared),
      bearer("AI", "ai", [["inference", "verified"]], { failureDomains: ["cloud"] }),
    ];
    const r = schedule({ ops: [design, assay, rep, synth], bearers: bs, budget: 100 }, "cost_first");
    expect(r.assignments).toHaveLength(1);
    expect(r.unmet.find((u) => u.op === "R")?.reasons).toContain("independence_violated");

    const unknown = [...bs.slice(0, 1), bearer("S3", "sensor", [["sensor", "verified"]], { failureDomains: [] }), bs[2], bearer("AI2", "ai", [["inference", "verified"]], { failureDomains: ["edge"] })];
    const r2 = schedule({ ops: [design, assay, rep], bearers: unknown, budget: 100 }, "cost_first");
    const placedOps = r2.assignments.map((a) => a.op);
    expect(placedOps).toContain("A");
    const stuck = r2.unmet.find((u) => u.op === "R");
    if (stuck) expect(stuck.reasons.some((x) => x.startsWith("independence"))).toBe(true);
    for (const a of r2.assignments) expect(a.bundle).not.toContain("S3");
  });

  it("proposed capability cannot authorise production, but can a bounded exploratory test", () => {
    const bs = [bearer("X", "sensor", [["alien", "proposed"]])];
    const prod = schedule({ ops: [op("P", ["alien"])], bearers: bs, budget: 100 }, "cost_first");
    expect(prod.assignments).toHaveLength(0);
    expect(prod.unmet[0].reasons).toEqual(["proposed_only"]);
    const expl = schedule({ ops: [op("E", ["alien"], { exploratory: true })], bearers: bs, budget: 100 }, "cost_first");
    expect(expl.assignments).toHaveLength(1);
    expect(expl.metrics.exploratory).toBe(1);
  });

  it("a person who has not joined, or who refused, is never assigned; the reason is consent, not capability", () => {
    const bs = [bearer("H", "human", [["design", "verified"]], { consenting: false })];
    const r = schedule({ ops: [op("Q", ["design"])], bearers: bs, budget: 100 }, "cost_first");
    expect(r.assignments).toHaveLength(0);
    expect(r.unmet[0].reasons).toEqual(["consent_absent"]);
  });

  it("expired capability and exhausted budget are reported as binding constraints", () => {
    expect(schedule({ ops: [op("Q", ["c"])], bearers: [bearer("M", "ai", [["c", "expired"]])], budget: 100 }, "cost_first").unmet[0].reasons).toEqual(["capability_expired"]);
    expect(schedule({ ops: [op("Q", ["c"])], bearers: [bearer("M", "ai", [["c", "verified"]])], budget: 1 }, "cost_first").unmet[0].reasons).toEqual(["budget_exhausted"]);
  });

  it("respects capacity Σ a(k)·y ≤ A(k) and the budget", () => {
    const bs = [bearer("M", "ai", [["c", "verified"]], { capacity: 5 })];
    const r = schedule({ ops: [op("1", ["c"]), op("2", ["c"]), op("3", ["c"])], bearers: bs, budget: 100 }, "cost_first");
    expect(r.assignments).toHaveLength(2);
    expect(r.unmet[0].reasons).toEqual(["capacity_exhausted"]);
  });

  it("allocation of an augmentation or a hazardous operation is flagged as needing approval", () => {
    expect(needsApproval({ hazard: "none", patterns: ["augmentation"] })).toBe(true);
    expect(needsApproval({ hazard: "instrument_control", patterns: ["repetition"] })).toBe(true);
    expect(needsApproval({ hazard: "none", patterns: ["repetition"] })).toBe(false);
    const r = schedule({ ops: [op("I", ["c"], { hazard: "instrument_control" })], bearers: [bearer("M", "robot", [["c", "verified"]])], budget: 100 }, "cost_first");
    expect(r.assignments[0].needsApproval).toBe(true);
  });
});

describe("§7 vector comparison and §12.12 exact reference", () => {
  const bs = [
    bearer("H", "human", [["a", "verified"], ["b", "verified"]], { capacity: 4 }),
    bearer("M", "ai", [["a", "verified"]], { capacity: 2 }),
  ];
  const input = { ops: [op("1", ["a"]), op("2", ["b"])], bearers: bs, budget: 100 };

  it("the exact reference never completes fewer operations than a greedy policy", () => {
    const ex = exactReference(input)!;
    for (const p of ["cost_first", "integration_first", "replication_first", "identifier"] as const) {
      expect(ex.metrics.assigned).toBeGreaterThanOrEqual(schedule(input, p).metrics.assigned);
    }
  });

  it("compare() reports regret and the non-dominated set, never a single total", () => {
    const c = compare(input);
    expect(c.results.every((r) => r.regret !== null && r.regret >= 0)).toBe(true);
    expect(c.results.some((r) => r.nonDominated)).toBe(true);
    expect(Object.keys(c.results[0].metrics)).not.toContain("score");
  });

  it("pareto keeps incomparable allocations", () => {
    const m = (assigned: number, humanTime: number) => ({ metrics: { ready: 2, assigned, unmet: 0, coverage: 1, humanTime, machineTime: 0, cost: 1, concentration: 1, replicationsPlaced: 0, exploratory: 0, checks: 0 } });
    expect(pareto([m(2, 4), m(1, 0), m(1, 4)])).toHaveLength(2);
  });

  it("on the seeded §12.12 instances greedy has positive regret somewhere and never beats exact", () => {
    const b = benchmark(64);
    expect(b.instances).toBe(64);
    expect(b.positiveRegret + b.equal).toBe(64);
    expect(b.positiveRegret).toBeGreaterThan(0);
    expect(b.meanExact).toBeGreaterThan(b.meanGreedy);
  });

  it("exact reference declines rather than pretending on large batches", () => {
    const many = Array.from({ length: 12 }, (_, i) => op(`O${i}`, ["a"]));
    expect(exactReference({ ops: many, bearers: bs, budget: 100 })).toBeNull();
  });
});

describe("§12 accounting comparison reproduces Table 2", () => {
  const a = accountingModel();
  const by = Object.fromEntries(a.means.map((m) => [m.policy, m]));
  it("192 records, no conservation or bound violations", () => {
    expect(a.records).toBe(192);
    expect(a.violations).toEqual([]);
  });
  it("matches the published means", () => {
    expect(by.professional).toMatchObject({ human: 90, unmet: 10, free: 0, access: 1 });
    expect(by.market).toMatchObject({ human: 90, unmet: 10, free: 0, access: 1 });
    expect(by.capital_ai.human).toBeCloseTo(67.75, 6);
    expect(by.capital_ai.unmet).toBeCloseTo(0.25, 6);
    expect(by.capital_ai.access).toBeCloseTo(0.889, 3);
    expect(by.central_ai.free).toBeCloseTo(5.563, 3);
    expect(by.distributed.free).toBeCloseTo(11.125, 6);
    expect(by.rsrs.free).toBeCloseTo(16.6875, 6);
    expect(by.rsrs.access).toBe(1);
  });
  it("AI policies share identical technical performance (no independent RSRS advantage)", () => {
    expect(new Set(["capital_ai", "central_ai", "distributed", "rsrs"].map((p) => by[p].human)).size).toBe(1);
  });
});

describe("§9 capabilities: proposed is not achieved", () => {
  const t = (kind: "performance" | "retention" | "transfer", outcome: "pass" | "fail", testedBy: string, at = 1) => ({ kind, outcome, testedBy, at: new Date(at) });
  it("a claim without independent tests stays proposed; self-tests are ignored", () => {
    const s = capabilityStatus({ kind: "ordinary", claimedBy: "me", bearerProfile: "me", validUntil: null, tests: [t("performance", "pass", "me")] });
    expect(s.status).toBe("proposed");
    expect(s.ignored).toBe(1);
  });
  it("augmentation needs performance, retention and transfer", () => {
    const base = { kind: "augmentation" as const, claimedBy: "me", bearerProfile: "me", validUntil: null };
    expect(capabilityStatus({ ...base, tests: [t("performance", "pass", "x")] }).status).toBe("testing");
    expect(capabilityStatus({ ...base, tests: [t("performance", "pass", "x"), t("retention", "pass", "y"), t("transfer", "pass", "x")] }).status).toBe("verified");
    expect(capabilityStatus({ ...base, tests: [t("performance", "pass", "x"), t("retention", "fail", "y"), t("transfer", "pass", "x")] }).status).toBe("not_established");
  });
  it("the latest independent result decides, and validity expires", () => {
    const tests = [t("performance", "fail", "x", 1), t("performance", "pass", "y", 2)];
    expect(capabilityStatus({ kind: "ordinary", claimedBy: "me", bearerProfile: null, validUntil: null, tests }).status).toBe("verified");
    expect(capabilityStatus({ kind: "ordinary", claimedBy: "me", bearerProfile: null, validUntil: new Date(0), tests }).status).toBe("expired");
  });
});

describe("§12.11 refusal, exit, appeal and re-entry", () => {
  it("refusal and exit are the participant's own; resolution needs someone else with authority", () => {
    expect(participationNext("active", "refuse", { isSelf: true, hasAuthority: false })).toEqual({ ok: true, to: "refused" });
    expect(participationNext("active", "refuse", { isSelf: false, hasAuthority: true })).toEqual({ ok: false, reason: "only_the_participant" });
    expect(participationNext("appeal_pending", "resolve", { isSelf: true, hasAuthority: true })).toEqual({ ok: false, reason: "appellant_cannot_resolve" });
    expect(participationNext("appeal_pending", "resolve", { isSelf: false, hasAuthority: false })).toEqual({ ok: false, reason: "no_authority_stays_pending" });
    expect(participationNext("eligible", "reenter", { isSelf: true, hasAuthority: false })).toEqual({ ok: true, to: "active" });
  });
});

describe("§13 lifecycles and §4 retirement", () => {
  it("assignment transitions", () => {
    expect(assignmentNext("proposed", "reserve")).toEqual({ ok: true, to: "reserved" });
    expect(assignmentNext("proposed", "start")).toEqual({ ok: false, reason: "transition_not_allowed" });
    expect(assignmentNext("running", "withdraw")).toEqual({ ok: true, to: "withdrawn" });
    expect(assignmentNext("checking", "verify_fail")).toEqual({ ok: true, to: "failed" });
  });
  it("retirement needs residual functions and no live dependants", () => {
    expect(retirementProblems({ status: "validated", residualFunctions: "" }, [])).toContain("retire_residual_missing");
    expect(retirementProblems({ status: "validated", residualFunctions: "kept as tacit-skill drill" }, [{ code: "S", status: "validated" }])).toContain("retire_live_dependants");
    expect(retirementProblems({ status: "completed", residualFunctions: "none beyond archive" }, [{ code: "S", status: "completed" }])).toEqual([]);
  });
});

describe("§8, §11 the seven redistribution records stay separate", () => {
  it("each kind has its own required fields and the inference it does not license", () => {
    expect(EVENT_KINDS).toHaveLength(7);
    for (const k of EVENT_KINDS) expect(EVENT_RULES[k].doesNotShow.length).toBeGreaterThan(20);
    expect(eventProblems("substitution", { operation: "A" }, "x")).toEqual(["missing:fromBearer", "missing:toBearer", "missing:performanceContract"]);
    expect(eventProblems("exclusion", { bearer: "H", accessEnded: "lab", decidedBy: "employer" }, null)).toEqual(["missing:evidence"]);
  });
});

describe("§12.13 successor evaluators", () => {
  it("separates record loss from power and recognition loss", () => {
    const ok = { witnessed: true, requestRecognised: true, challengeChangedSelection: true, recordAvailable: true };
    expect(probeVerdict(ok)).toBe("intact");
    expect(probeVerdict({ ...ok, recordAvailable: false })).toBe("record_loss");
    expect(probeVerdict({ ...ok, challengeChangedSelection: false })).toBe("power_loss");
    expect(probeVerdict({ ...ok, requestRecognised: false })).toBe("recognition_loss");
    expect(probeVerdict({ ...ok, witnessed: false })).toBe("unwitnessed");
  });
  it("adoption is blocked by power loss, a removed floor or a missing cross-version test", () => {
    const good = {
      status: "trial" as const, crossVersion: { workload: "w", incumbent: { backlog: 2, verified: 3, rightsViolations: 0 }, successor: { backlog: 1, verified: 4, rightsViolations: 0 } },
      probe: "record_loss" as const, floors: { refusal_route: true, appeal_route: true, independent_replication: true, basic_provision_untouched: true },
      lostCapacities: "None found in cross-version audit", proposalAdopted: true, trialEnded: true,
    };
    expect(contractAdoptionProblems(good)).toEqual([]);
    expect(contractAdoptionProblems({ ...good, probe: "power_loss" })).toContain("probe_power_loss");
    expect(contractAdoptionProblems({ ...good, floors: { ...good.floors, appeal_route: false } })).toContain("floor_appeal_route");
    expect(contractAdoptionProblems({ ...good, crossVersion: null })).toContain("cross_version_missing");
  });
});

describe("JA/EN dictionaries", () => {
  it("every enum has a label in both languages and Japanese differs from English", async () => {
    const { rsDict } = await import("@/lib/rsrs/i18n");
    const core = await import("@/lib/rsrs/core");
    const en = rsDict("en"), ja = rsDict("ja");
    const sets: [Record<string, string>, readonly string[]][] = [
      [ja.pat_, core.PATTERNS], [ja.bk_, core.BEARER_KINDS], [ja.hz_, core.HAZARDS], [ja.ost_, core.OP_STATUSES], [ja.ast_, core.ASSIGNMENT_STATUSES],
      [ja.aact_, core.ASSIGNMENT_ACTIONS], [ja.cst_, core.CAP_STATUSES], [ja.ck_, core.CLAIM_KINDS], [ja.tk_, core.TEST_KINDS], [ja.pst_, core.PARTICIPATION_STATES],
      [ja.pact_, core.PARTICIPATION_ACTIONS], [ja.ek_, core.EVENT_KINDS], [ja.rule, core.EVENT_KINDS], [ja.pol_, core.POLICIES], [ja.why_, core.UNMET_REASONS],
      [ja.kst_, core.CONTRACT_STATUSES], [ja.pv_, core.PROBE_VERDICTS], [ja.fl_, core.FLOORS], [ja.acc_, core.ACCOUNTING_POLICIES],
    ];
    // Short acronyms ("AI", "RSRS") stay as they are; everything else is in Japanese.
    for (const [m, keys] of sets) for (const k of keys) expect(m[k], k).toMatch(/[\u3040-\u30ff\u4e00-\u9fff]|^[A-Z]{2,4}$/);
    for (const k of core.PATTERNS) expect(ja.patTable[k].validation).not.toBe(en.patTable[k].validation);
    for (const f of new Set(core.EVENT_KINDS.flatMap((k) => core.EVENT_RULES[k].requires))) expect(ja.fld_[f as keyof typeof ja.fld_], f).toBeTruthy();
    expect(Object.keys(ja.err_).sort()).toEqual(Object.keys(en.err_).sort());
    // every adoption blocker the core can emit has a label
    const blockers = core.contractAdoptionProblems({ status: "adopted", crossVersion: { workload: "", incumbent: { backlog: 0, verified: 0, rightsViolations: 0 }, successor: { backlog: 0, verified: 0, rightsViolations: 1 } }, probe: null, floors: {}, lostCapacities: null, proposalAdopted: true, trialEnded: false });
    for (const b of blockers) expect(ja.blk_[b as keyof typeof ja.blk_], b).toBeTruthy();
  });
});
