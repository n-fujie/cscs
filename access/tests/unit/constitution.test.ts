import { describe, expect, it } from "vitest";
import {
  checkCapacity, checkConversion, creditorClassReport, dispositionProblems, evaluateThreshold, expiryNext, gateSummary, hasRight,
  interpretRdtCdt, mandateProblems, REGISTERS, scopeFields, timeDividend, TRANSMISSIONS, type ExpiryState,
} from "@/lib/constitution/core";
import { rdtThreshold } from "@/lib/rcs/rdt";

// Book VII. These tests check that the software enforces the text's rules; they say nothing about
// whether any real institution would behave this way.
describe("§2 non-conversion constitution", () => {
  it("has the eight registers of §2", () => {
    expect(REGISTERS).toHaveLength(8);
  });
  it("refuses to turn research evidence into financial eligibility, and quotes why", () => {
    const d = checkConversion("research_evidence", "financial_obligation", "reservation_confirmation");
    expect(d.allowed).toBe(false);
    if (!d.allowed) {
      expect(d.reason).toMatch(/cannot automatically become a financial guarantee/);
      expect(d.prohibitedInference).toMatch(/Contribution proves a debt/);
    }
  });
  it("refuses a guarantee validating a result, contribution becoming rank, and any contribution test on basic provision", () => {
    expect(checkConversion("financial_obligation", "research_evidence", "x").allowed).toBe(false);
    expect(checkConversion("research_evidence", "collective_authority", "appeal_reference").allowed).toBe(false);
    expect(checkConversion("financial_obligation", "collective_authority", "x").allowed).toBe(false);
    for (const from of ["research_evidence", "capability_operation", "financial_obligation"] as const) expect(checkConversion(from, "basic_provision", "x").allowed).toBe(false);
  });
  it("allows only the six scoped transmissions of §3, in their own direction", () => {
    for (const [kind, t] of Object.entries(TRANSMISSIONS)) {
      expect(checkConversion(t.from, t.to, kind).allowed).toBe(true);
      expect(checkConversion(t.to, t.from, kind).allowed).toBe(false);
    }
    expect(checkConversion("capability_operation", "opportunity_delivery", "full_history").allowed).toBe(false);
  });
  it("a reference carries only declared fields; the rest is dropped", () => {
    const s = scopeFields("reservation_confirmation", { reservation_id: "r1", max_exposure: 5, research_rank: 1, neural_signal: "…" });
    expect(s.kept).toEqual({ reservation_id: "r1", max_exposure: 5 });
    expect(s.dropped.sort()).toEqual(["neural_signal", "research_rank"]);
  });
  it("supported needs evidence; not applicable needs a reason; not observed needs neither", () => {
    expect(dispositionProblems("supported", {})).toContain("supported_requires_evidence");
    expect(dispositionProblems("not_applicable", {})).toContain("not_applicable_requires_reason");
    expect(dispositionProblems("not_observed", {})).toEqual([]);
  });
});

describe("§3 capacity", () => {
  it("admits g only when A − committed ≥ g", () => {
    expect(checkCapacity({ available: 10, stale: false, existing: 7, requested: 3, institutionOperating: true })).toEqual({ ok: true, remaining: 0 });
    expect(checkCapacity({ available: 10, stale: false, existing: 7, requested: 4, institutionOperating: true }).ok).toBe(false);
  });
  it("blocks new commitments without a current certificate or while the institution is expiring", () => {
    expect(checkCapacity({ available: null, stale: false, existing: 0, requested: 1, institutionOperating: true })).toMatchObject({ ok: false, reason: "capacity_unverified" });
    expect(checkCapacity({ available: 10, stale: true, existing: 0, requested: 1, institutionOperating: true })).toMatchObject({ ok: false, reason: "certificate_stale" });
    expect(checkCapacity({ available: 10, stale: false, existing: 0, requested: 1, institutionOperating: false })).toMatchObject({ ok: false, reason: "institution_not_operating" });
  });
});

describe("§4 discard thresholds share an interface, not a definition", () => {
  const at = (i: number) => new Date(2026, 0, i).toISOString();
  const sup = (register: string, i = 1) => ({ register, disposition: "supported" as const, created_at: at(i) });
  it("RDT feasibility needs T ∧ E ∧ I ∧ D; the economic RDT reads E alone; X stays apart", () => {
    const v = evaluateThreshold("RDT", "local", [sup("T"), sup("E")]);
    expect(v.economicThreshold).toBe("established");
    expect(v.feasibility).toBe("not_established");
    expect(v.open.map((o) => o.register)).toEqual(["I", "D"]);
    const all = evaluateThreshold("RDT", "local", [sup("T"), sup("E"), sup("I"), sup("D")]);
    expect(all.feasibility).toBe("established");
    expect(all.observed.X.disposition).toBe("not_observed");
  });
  it("an observed exclusion does not establish feasibility", () => {
    const v = evaluateThreshold("WDT", "local", [sup("X")]);
    expect(v.feasibility).toBe("not_established");
    expect(v.observed.X.disposition).toBe("supported");
  });
  it("CDT local needs T ∧ D ∧ G ∧ V; wider also needs S; a removal event is not a finding", () => {
    const four = [sup("T"), sup("D"), sup("G"), sup("V"), sup("removal")];
    expect(evaluateThreshold("CDT", "local", four).feasibility).toBe("established");
    expect(evaluateThreshold("CDT", "wider", four).feasibility).toBe("not_established");
    expect(evaluateThreshold("CDT", "local", [sup("removal")]).feasibility).toBe("not_established");
    expect(evaluateThreshold("CDT", "local", [sup("removal")]).notes.join(" ")).toMatch(/not a threshold finding/);
  });
  it("the latest finding per register counts; a contradiction is reported as such", () => {
    const v = evaluateThreshold("RDT", "local", [sup("T", 1), { register: "T", disposition: "contradicted", created_at: at(2) }, sup("E"), sup("I"), sup("D")]);
    expect(v.feasibility).toBe("contradicted");
  });
  it("reads the §4 table", () => {
    expect(interpretRdtCdt(true, false)).toMatch(/coexist with continued capital dependence/);
    expect(interpretRdtCdt(true, true)).toMatch(/neither actual exclusion nor legitimate transition follows/);
  });
  it("the personal RDT log uses the same interface", () => {
    const obs = ["technical_substitutability", "economic_incentive", "institutional_authority", "durability"].map((axis) => ({ axis, status: "supported", evidence_level: "A_documented", occurred_at: null, created_at: at(1) }));
    expect(rdtThreshold(obs).feasibility).toBe("established");
    expect(rdtThreshold(obs.slice(0, 2)).feasibility).toBe("not_established");
  });
});

describe("§4 safeguards against a new creditor class", () => {
  it("mandates are bounded and functions separated", () => {
    const ends_at = new Date(Date.now() + 86_400_000);
    expect(mandateProblems([], { function: "review", days: 400 })).toContain("mandate_term_out_of_bounds");
    expect(mandateProblems([{ function: "risk_issuance", ends_at }], { function: "review", days: 30 })).toContain("functions_must_be_separated");
    expect(mandateProblems([{ function: "risk_issuance", ends_at, ended_at: new Date() }], { function: "review", days: 30 })).toEqual([]);
  });
  it("reports concentration of mandates among the largest guarantors as facts", () => {
    const r = creditorClassReport([
      { profileId: "a", activePledges: 9, mandates: ["risk_issuance"] },
      { profileId: "b", activePledges: 1, mandates: [] },
      { profileId: "c", activePledges: 0, mandates: ["review"] },
    ]);
    expect(r.shareOfMandatesHeldByTopTenthOfPledgers).toBe(0.5);
    expect(r).not.toHaveProperty("score");
  });
});

describe("§7 time dividend", () => {
  it("work moved to unpaid participants is not a reduction; required output is recapture", () => {
    const r = timeDividend([
      { phase: "before", category: "oversight", bearer: "self", hours: 10 },
      { phase: "before", category: "discretionary", bearer: "self", hours: 5, supportAdequate: true },
      { phase: "after", category: "oversight", bearer: "unpaid_participant", hours: 10 },
      { phase: "after", category: "discretionary", bearer: "self", hours: 10, supportAdequate: true, outputRequired: true },
      { phase: "after", category: "discretionary", bearer: "self", hours: 5, supportAdequate: true },
    ]);
    expect(r.ownNecessaryReduction).toBe(10);
    expect(r.humanNecessaryReduction).toBe(0);
    expect(r.shiftedToUnpaid).toBe(10);
    expect(r.recaptured).toBe(10);
    expect(r.dividend).toBe(0);
  });
  it("only supported, unconditioned discretionary time counts", () => {
    const r = timeDividend([
      { phase: "before", category: "execution", bearer: "self", hours: 20 },
      { phase: "after", category: "execution", bearer: "automated", hours: 20 },
      { phase: "after", category: "discretionary", bearer: "self", hours: 8, supportAdequate: true },
      { phase: "after", category: "discretionary", bearer: "self", hours: 12, supportAdequate: false },
    ]);
    expect(r.dividend).toBe(8);
  });
});

describe("§8 gates", () => {
  it("no overall score; a mandatory failure restricts operation whatever else is met", () => {
    const at = new Date().toISOString();
    const s = gateSummary([{ gate: "science", status: "met", created_at: at }, { gate: "delivery", status: "met", created_at: at }, { gate: "authority", status: "not_met", created_at: at }]);
    expect(s.operation).toBe("restricted_or_suspended");
    expect(s.failedMandatory).toEqual(["authority"]);
    expect(s).not.toHaveProperty("score");
    expect(gateSummary([]).operation).toBe("not_demonstrated");
  });
});

describe("§9 expiry", () => {
  const base: ExpiryState = {
    status: "proposed", kind: "retire", hasSuccessor: false, proposalStatus: "adopted", objectionUntil: new Date(Date.now() - 1000),
    openObjections: 0, criteria: Object.fromEntries(["basic_provision", "research_freedom", "independent_verification", "safe_refusal", "funded_obligations", "rule_revision_power"].map((c) => [c, { retained: true, how: "by X" }])),
    obligationsDeclared: true, obligations: [], retentionPlans: 1, recourse: [], runoffFunding: "reserve", runoffUntil: new Date(Date.now() + 1e9),
  };
  it("an administrator alone cannot expire the institution: a collective decision and the objection window are needed", () => {
    expect(expiryNext({ ...base, proposalStatus: null }).blockers).toContain("collective_decision_not_adopted");
    expect(expiryNext({ ...base, objectionUntil: new Date(Date.now() + 1e6) }).blockers).toContain("objection_window_open");
    expect(expiryNext({ ...base, kind: "replace" }).blockers).toContain("successor_required");
    expect(expiryNext(base).next).toBe("transition");
  });
  it("transition needs inventory, retention, funded run-off and a recourse channel tested before transfer", () => {
    const t = { ...base, status: "transition" as const };
    expect(expiryNext(t).blockers).toEqual(["recourse_untested_before_transfer"]);
    expect(expiryNext({ ...t, recourse: [{ phase: "before", worked: true }] }).next).toBe("run_off");
  });
  it("completion needs every obligation discharged or accepted, and recourse during and after (endpoints alone do not count)", () => {
    const r = { ...base, status: "run_off" as const, recourse: [{ phase: "before" as const, worked: true }, { phase: "after" as const, worked: true }],
      obligations: [{ status: "replaced_equivalent" as const, holderAccepted: false }] };
    expect(expiryNext(r).blockers).toEqual(["replacement_not_accepted_by_holder", "recourse_untested_during_transfer"]);
  });
});

describe("productive resource rights", () => {
  it("one right never implies another", () => {
    const rights = [{ right: "own" as const, holder: "collective", valid_until: null }];
    expect(hasRight(rights, "collective", "own")).toBe(true);
    expect(hasRight(rights, "collective", "stop")).toBe(false);
  });
});

describe("Japanese for every fixed constitution text", () => {
  it("translates register rules, gate texts, notes and refusal reasons", async () => {
    const { cxText } = await import("@/lib/constitution/i18n");
    const { GATE_TEXT, REGISTER_RULES, REGISTER_MEANING } = await import("@/lib/constitution/core");
    const fixed = [
      ...Object.values(REGISTER_MEANING).flatMap((m) => Object.values(m)),
      ...Object.values(REGISTER_RULES).flatMap((r) => [r.function, r.prohibited]),
      ...Object.values(GATE_TEXT).flatMap((g) => [g.required, g.defeating]),
      ...evaluateThreshold("CDT", "local", [{ register: "removal", disposition: "supported", created_at: new Date() }]).notes,
      ...evaluateThreshold("WDT", "local", []).notes,
      ...creditorClassReport([]).notes, ...gateSummary([]).notes,
      ...timeDividend([{ phase: "after", category: "oversight", bearer: "unpaid_participant", hours: 2 }, { phase: "after", category: "oversight", bearer: "upstream_supplier", hours: 2 },
        { phase: "after", category: "discretionary", bearer: "self", hours: 1, outputRequired: true }, { phase: "after", category: "discretionary", bearer: "self", hours: 1 }]).notes,
    ];
    for (const [f, t] of [["research_evidence", "financial_obligation"], ["financial_obligation", "research_evidence"], ["research_evidence", "collective_authority"], ["financial_obligation", "collective_authority"],
      ["capability_operation", "collective_authority"], ["capability_operation", "basic_provision"], ["research_evidence", "basic_provision"], ["financial_obligation", "basic_provision"],
      ["basic_provision", "responsibility_control"], ["opportunity_delivery", "research_evidence"], ["basic_provision", "basic_provision"]] as const) {
      const d = checkConversion(f, t, "x");
      if (!d.allowed) fixed.push(d.reason);
    }
    const missing = fixed.filter((s) => cxText("ja", s) === s);
    expect(missing).toEqual([]);
  });
});
