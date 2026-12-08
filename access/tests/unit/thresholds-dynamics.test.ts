import { describe, expect, it } from "vitest";
import type { SBearer, SOp, ScheduleInput } from "@/lib/rsrs/core";
import { assertNoPersonDecision, seriesReading, step, type SeriesSpec, type StepState } from "@/lib/thresholds/dynamics";

const op = (code: string, caps: string[]): SOp => ({ id: code, code, caps, duration: 1, dependsOn: [], replicates: null, hazard: "none", patterns: ["repetition"], exploratory: false, status: "validated", evidenceValid: true });
const bearer = (code: string, kind: SBearer["kind"], owner: string, caps: string[], cost: number): SBearer => ({
  id: code, code, kind, owner, failureDomains: [code], capacity: 5, costPerUnit: cost, caps: caps.map((cap) => ({ cap, status: "verified" as const })), consenting: true,
});
const spec: SeriesSpec = { contributorBearers: ["H0"], providerOwner: "ProviderCo", essentialOps: [], floor: 1, relative: 0.95, window: 2, dependenceTolerance: 0.05 };
const run = (input: ScheduleInput, n = 1, declared = {}) => {
  const s: StepState[] = [];
  for (let i = 0; i < n; i++) s.push(step(s, input, "cost_first", spec, declared));
  return s;
};

describe("researcher substitution and capital dependence: all three directions", () => {
  it("increases: without the researcher, the essential assay moves to the provider", () => {
    const input: ScheduleInput = { budget: 100, ops: [op("ASSAY", ["assay"]), op("DESIGN", ["design"])], bearers: [
      bearer("H0", "human", "commons", ["assay"], 1), bearer("P1", "robot", "ProviderCo", ["assay"], 3), bearer("C1", "compute", "commons", ["design"], 1)] };
    const [s] = run(input);
    expect(s.base.dependence).toBe(0);
    expect(s.withoutContributor.dependence).toBe(0.5);
    expect(s.substitution).toBe("increases_capital_dependence");
  });
  it("decreases: the researcher's route used the provider's calibration; the commons route does not", () => {
    const input: ScheduleInput = { budget: 100, ops: [op("ASSAY", ["assay", "cal"])], bearers: [
      bearer("H0", "human", "commons", ["assay"], 1), bearer("P1", "calibration", "ProviderCo", ["cal"], 1), bearer("C1", "instrument", "commons", ["assay", "cal"], 5)] };
    const [s] = run(input);
    expect(s.base.dependence).toBe(1);
    expect(s.withoutContributor.dependence).toBe(0);
    expect(s.substitution).toBe("decreases_capital_dependence");
  });
  it("unchanged: the researcher was not on a capital-mediated route either way", () => {
    const input: ScheduleInput = { budget: 100, ops: [op("ASSAY", ["assay"]), op("SYNTH", ["synth"])], bearers: [
      bearer("H0", "human", "commons", ["assay"], 1), bearer("C2", "instrument", "commons", ["assay"], 2), bearer("P1", "compute", "ProviderCo", ["synth"], 1)] };
    const [s] = run(input);
    expect(s.base.dependence).toBe(0.5);
    expect(s.withoutContributor.dependence).toBe(0.5);
    expect(s.substitution).toBe("leaves_capital_dependence_unchanged");
  });
});

describe("RDT reached does not imply CDT reached", () => {
  const input: ScheduleInput = { budget: 100, ops: [op("ASSAY", ["assay"])], bearers: [
    bearer("H0", "human", "commons", ["assay"], 1), bearer("P1", "robot", "ProviderCo", ["assay"], 3)] };
  it("technical retention without H0 holds through the provider; without the provider it fails at no cost to the RDT reading", () => {
    const steps = run(input, 3, { E: true, I: true, basicProvisionFunded: true, reserveAboveFloor: true, repairRoute: true, appealCompleted: true, bindingAmendment: true, consequentialChange: true, privateReturnVeto: false, upstreamDisplaced: false });
    const last = steps[2];
    expect(last.rdt.T).toBe("supported");
    expect(last.rdt.D).toBe("supported");
    expect(last.rdt.feasibility).toBe("supported");
    // CDT: provider withdrawn, H0 held fixed — retention holds because H0 is still there
    expect(last.cdt.T).toBe("supported");
    expect(last.cdt.local).toBe("supported");
    // X is never computed
    expect(last.rdt.X).toBe("not_observed");
  });
  it("with no commons route and no researcher-held route, RDT can pass while CDT fails", () => {
    const input2: ScheduleInput = { budget: 100, ops: [op("ASSAY", ["assay"])], bearers: [bearer("H0", "human", "commons", ["cal"], 1), bearer("P1", "robot", "ProviderCo", ["assay"], 3)] };
    const steps = run(input2, 2, { E: true, I: true, basicProvisionFunded: true, reserveAboveFloor: true, repairRoute: true, appealCompleted: true, bindingAmendment: true, consequentialChange: true, privateReturnVeto: false, upstreamDisplaced: false });
    expect(steps[1].rdt.feasibility).toBe("supported");
    expect(steps[1].cdt.T).toBe("contradicted");
    expect(steps[1].cdt.local).toBe("contradicted");
    expect(steps[1].notes).toContain("rdt_reached_without_cdt");
    expect(seriesReading(steps).rdtWithoutCdt).toBe(1); // step 0: durability window not yet complete
  });
  it("unknown declared inputs stay unresolved, never false; durability waits for the whole window", () => {
    const [s] = run(input, 1);
    expect(s.rdt.E).toBe("unresolved");
    expect(s.rdt.D).toBe("unresolved");
    expect(s.cdt.window.complete).toBe(false);
    expect(s.cdt.window.local).toBe("unresolved");
  });
});

describe("time series", () => {
  it("separates uninterrupted, interrupted and recovered access to the essential panel", () => {
    const ok: ScheduleInput = { budget: 100, ops: [op("ASSAY", ["assay"])], bearers: [bearer("H0", "human", "commons", ["assay"], 1)] };
    const lost: ScheduleInput = { ...ok, bearers: [] };
    const s: StepState[] = [];
    for (const inp of [ok, ok, lost, ok]) s.push(step(s, inp, "cost_first", spec, {}));
    const r = seriesReading(s);
    expect(r.opportunity.fullByStep).toEqual([true, true, false, true]);
    expect(r.opportunity.route).toBe("recovered");
    expect(r.opportunity.lapses).toBe(1);
    expect(r.capabilityRetention).toEqual([1, 1, 0, 1]);
    expect(r.reallocation[1]).toBe(0);
    expect(r.capitalDependence.byStep[2]).toBeNull(); // nothing allocated: not observed, not zero
  });
});

describe("no transfer to person decisions", () => {
  it("refuses employment, exclusion or person fields anywhere in the input", () => {
    expect(() => assertNoPersonDecision({ E: true, employment: "terminate" })).toThrow(/person_decision_field_refused/);
    expect(() => assertNoPersonDecision({ nested: { personId: "x" } })).toThrow();
    expect(() => assertNoPersonDecision({ E: true, I: null })).not.toThrow();
  });
});
