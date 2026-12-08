import { describe, expect, it } from "vitest";
import * as X from "@/lib/integration/sim";

// Spec §10. Synthetic model: these tests check its structure and the direction of each mechanism under its
// own assumptions — not any claim about real institutions.
const seeds = X.seedList(6);
const r = X.simulate(X.DEFAULT_PARAMS, seeds, false);
const cond = (name: string) => [...r.main, ...r.ablation].find((c) => c.condition === name)!;
const m = (name: string, k: X.Outcome) => cond(name).outcomes[k].mean!;
const f = (name: string, k: X.Failure) => cond(name).failures[k].mean;

describe("structure", () => {
  it("deterministic: the same seeds give the same result", () => {
    expect(X.stableJson(X.simulate(X.DEFAULT_PARAMS, seeds, false))).toBe(X.stableJson(r));
  });
  it("no composite score: outcomes and detectors are reported apart", () => {
    expect(X.stableJson(r)).not.toMatch(/"(score|rank|total|composite)"/i);
    expect(Object.keys(cond("cscs").outcomes)).toEqual([...X.OUTCOMES]);
    expect(Object.keys(cond("cscs").failures)).toEqual([...X.FAILURES]);
    expect(X.FAILURES).toHaveLength(8);
  });
  it("labelled synthetic; control has no CSCS to expire and no guarantee to class", () => {
    expect(r.synthetic).toBe(true);
    expect(f("control", "cscsExpiry")).toBeNull();
    expect(f("control", "guaranteeClassing")).toBeNull();
  });
  it("common random numbers: staff help changes housing only, never research", () => {
    for (const k of ["researchAccess", "newcomerAccess", "falseExclusion", "researchOutput", "opsLostOutage"] as const) expect(m("staffOnly", k)).toBe(m("control", k));
    expect(m("staffOnly", "moveIn")).toBeGreaterThan(m("control", "moveIn"));
    expect(m("staffOnly", "staffHours")).toBeGreaterThan(0);
  });
  it("Book VII §8 arms: neither the scheduler alone nor the resource base alone reproduces the coupled arm", () => {
    expect(r.main.map((c) => c.condition)).toEqual(["control", "staffOnly", "schedulerOnly", "resourceOnly", "cscs", "cscsDegraded"]);
    for (const arm of ["schedulerOnly", "resourceOnly"]) {
      expect(m("cscs", "moveIn")).toBeGreaterThan(m(arm, "moveIn"));
      expect(m("cscs", "researchAccess")).toBeGreaterThan(m(arm, "researchAccess"));
    }
    expect(f("resourceOnly", "assetRemonopolisation")!).toBeLessThan(f("control", "assetRemonopolisation")!);
  });
  it("one ablation per mechanism, every mechanism has a source", () => {
    expect(r.ablation.map((a) => a.condition)).toEqual(X.MECHANISMS.map((k) => `cscs_without_${k}`));
    for (const k of X.MECHANISMS) expect(X.MECHANISM_SOURCE[k]).toBeTruthy();
  });
});

describe("each mechanism acts where it should (under the model's assumptions)", () => {
  it("RSRS: removing it brings back credit capital and fixed opportunity", () => {
    expect(m("cscs_without_rsrs", "falseExclusion")).toBeGreaterThan(m("cscs", "falseExclusion"));
    expect(cond("cscs_without_rsrs").flagRate.creditCapital).toBeGreaterThan(cond("cscs").flagRate.creditCapital!);
    expect(cond("cscs_without_rsrs").flagRate.opportunityFixation).toBeGreaterThan(cond("cscs").flagRate.opportunityFixation!);
  });
  it("time return (WDT): without it saved hours are recaptured and workers discarded", () => {
    expect(f("cscs_without_timeReturn", "freeTimeRecapture")).toBe(1);
    expect(f("cscs", "freeTimeRecapture")).toBe(0);
    expect(m("cscs_without_timeReturn", "workerDiscards")).toBeGreaterThan(0);
  });
  it("collective assets: without them the share market re-monopolises", () => {
    expect(f("cscs_without_collectiveAssets", "assetRemonopolisation")!).toBeGreaterThan(0);
    expect(f("cscs", "assetRemonopolisation")).toBe(0);
  });
  it("dependency diversification: without it an outage loses operations", () => {
    expect(m("cscs_without_dependencyDiversification", "opsLostOutage")).toBeGreaterThan(0);
    expect(m("cscs", "opsLostOutage")).toBe(0);
  });
  it("scoped protection: a broad freeze excludes far more person-periods", () => {
    expect(m("cscs_without_scopedProtection", "collateralExclusion")).toBeGreaterThan(m("cscs", "collateralExclusion"));
  });
  it("recourse and the guarantee: approval is not move-in", () => {
    expect(m("cscs_without_recourse", "approvalWithoutMoveIn")).toBeGreaterThan(m("cscs", "approvalWithoutMoveIn"));
    expect(m("cscs_without_collectiveGuarantee", "moveIn")).toBeLessThan(m("cscs", "moveIn"));
    expect(f("cscs_without_collectiveGuarantee", "guaranteeClassing")).toBeNull();
  });
  it("the model can report CSCS failing: the collective guarantee classes itself", () => {
    expect(f("cscs", "guaranteeClassing")!).toBeGreaterThan(0.5);
  });
});

describe("institutional expiry", () => {
  it("degraded CSCS is caught by its own expiry review; run-off keeps guarantees", () => {
    const deg = cond("cscsDegraded");
    expect(deg.flagRate.cscsExpiry!).toBeGreaterThan(0);
    const run = seeds.map((s) => X.runOnce(X.DEFAULT_PARAMS, X.CONDITIONS.cscsDegraded.flags, s)).find((x) => x.expiredAt !== null)!;
    expect(run.expiredAt).toBeGreaterThan(0);
  });
  it("without the expiry review the same degraded CSCS never expires", () => {
    const flags = { ...X.CONDITIONS.cscsDegraded.flags, institutionalExpiry: false };
    expect(seeds.every((s) => X.runOnce(X.DEFAULT_PARAMS, flags, s).expiredAt === null)).toBe(true);
  });
});

describe("sensitivity", () => {
  it("five parameters at three levels, control and CSCS at each", () => {
    const s = X.sensitivity(X.DEFAULT_PARAMS, X.seedList(2));
    expect(s.map((x) => x.param)).toEqual(Object.keys(X.SENSITIVITY));
    for (const x of s) { expect(x.levels).toHaveLength(3); for (const l of x.levels) expect(Object.keys(l.cscs.flagRate)).toEqual([...X.FAILURES]); }
  });
});
