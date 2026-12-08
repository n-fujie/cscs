import { describe, expect, it } from "vitest";
import { CAP_YEN, population, scenarios } from "@/lib/recourse/core";
import { ARMS2, PROFILES, decomposition, runArm2, runOffCheck, secondPanel } from "@/lib/recourse/panel2";

describe("Recourse second panel (independent reimplementation)", () => {
  const p = secondPanel([0, 1, 2, 3, 4, 5, 6, 7], ["ideal", "joint_stress", "sponsor_exit"]);

  it("has 8 profiles × 11 arms; the ideal profile reproduces the first panel record for record (1,536 records)", () => {
    expect(PROFILES).toHaveLength(8);
    expect(ARMS2).toHaveLength(11);
    expect(p.regression).toEqual({ checked: 1536, mismatches: 0 });
    expect(p.conditionsPerProfile).toBe(256);
    expect(p.records).toBe(3 * 11 * 256);
  });

  it("keeps the staffed-only comparison arm identical in access, and separates platform from mechanisms", () => {
    expect(p.staffedIdentical).toBe(true);
    const dec = decomposition(p.rows, "joint_stress");
    expect(dec.platform.access).toBe(0);
    expect(dec.platform.cost).toBe(480_000);
  });

  it("measures approval, access, continuation, lapse and recovery separately and keeps their ordering", () => {
    expect(p.violations).toEqual([]);
    for (const r of p.rows) {
      expect(r.timely).toBeLessThanOrEqual(r.approvals);
      expect(r.moveIns).toBeLessThanOrEqual(r.timely);
      expect(r.retained90).toBeLessThanOrEqual(r.retained30);
      expect(r.retained30).toBeLessThanOrEqual(r.moveIns);
      expect(r.recovered).toBeLessThanOrEqual(r.moveIns);
    }
    const full = p.rows.find((r) => r.profile === "joint_stress" && r.arm === "full")!;
    expect(full.approvals).toBeGreaterThan(full.moveIns); // approval is not access
    expect(full.moveIns).toBeGreaterThan(full.retained90); // access is not continuation
  });

  it("maintains run-off after sponsor exit as state transitions: no new guarantee, every open obligation settled, cash identity holds", () => {
    const sc = scenarios().find((s) => s.smallFacility && s.shock && !s.scarce)!;
    const r = runArm2("full", "sponsor_exit", sc, 3, population(3));
    expect(r.openAtExit.length).toBeGreaterThan(0);
    expect(runOffCheck(r, 20 * CAP_YEN)).toEqual([]);
    const exitAt = r.runOff.findIndex((s) => s.event === "exit");
    expect(r.runOff.slice(exitAt + 1).every((s) => s.event === "claim" || s.event === "release")).toBe(true);
    expect(r.exitDenials).toBeGreaterThan(0);
    expect(r.reserve.liquid).toBe(20 * CAP_YEN + r.topups - r.paidClaims);
    expect(r.topups).toBe(6 * CAP_YEN); // only the first top-up arrives
    expect(Object.keys(r.reserve.open)).toEqual([]);
    const se = p.rows.find((x) => x.profile === "sponsor_exit" && x.arm === "full")!;
    expect(se.exitDenials).toBeGreaterThan(0);
  });

  it("runs the authorisation chain: under joint stress some runs have no effective amendment, under ideal all do", () => {
    const js = p.rows.find((r) => r.profile === "joint_stress" && r.arm === "full")!;
    const id = p.rows.find((r) => r.profile === "ideal" && r.arm === "full")!;
    expect(id.noEffectiveAmendment).toBe(0);
    expect(js.noEffectiveAmendment).toBeGreaterThan(0);
    expect(js.proposalsNoSignature + js.signatureNoActivation).toBe(js.noEffectiveAmendment);
  });
});
