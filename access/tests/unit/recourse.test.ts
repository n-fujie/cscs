import { describe, expect, it } from "vitest";
import * as core from "@/lib/recourse/core";
import {
  accessProblems, accessReading, admissible, applyReserve, ARMS, CAP_YEN, emptyReserve, funnel, holdSecuredInTime, paired, panel, population, runArm, runReserve,
  scenarios, sixCase, subtractionVerdict, transactionView, type AccessEvent,
} from "@/lib/recourse/core";
import { rcDict } from "@/lib/recourse/i18n";

const ev = (stage: AccessEvent["stage"], occurred_on = "2026-12-01"): AccessEvent => ({ stage, occurred_on });

describe("§2 operational states", () => {
  it("a later state never stands in for an earlier one", () => {
    expect(accessProblems([], { stage: "moved_in", occurred_on: "2026-12-01", evidence: "Keys handed over" })).toContain("requires_contract_signed");
    expect(accessProblems([ev("approved_conditional")], { stage: "timely", occurred_on: "2026-12-02" })).toEqual(["requires_approved"]);
    expect(accessProblems([ev("approved")], { stage: "timely", occurred_on: "2026-12-02" })).toEqual([]);
  });
  it("contract, possession and continuity need independent evidence; dates follow prerequisites", () => {
    const evs = [ev("approved"), ev("timely"), ev("unit_offered"), ev("contract_signed", "2026-12-05")];
    expect(accessProblems(evs, { stage: "moved_in", occurred_on: "2026-12-06" })).toEqual(["evidence_required"]);
    expect(accessProblems(evs, { stage: "moved_in", occurred_on: "2026-12-04", evidence: "Lease" })).toEqual(["before_prerequisite"]);
    expect(accessProblems(evs, { stage: "contract_signed", occurred_on: "2026-12-06", evidence: "x" })).toContain("already_recorded");
  });
  it("lapses repeat; a restore needs an open lapse; one exit only", () => {
    expect(accessProblems([], { stage: "support_restored", occurred_on: "2026-12-01" })).toContain("requires_support_lapsed");
    expect(accessProblems([ev("support_lapsed"), ev("support_restored")], { stage: "support_restored", occurred_on: "2026-12-02" })).toEqual(["no_open_lapse"]);
    expect(accessProblems([ev("support_lapsed"), ev("support_restored")], { stage: "support_lapsed", occurred_on: "2026-12-02" })).toEqual([]);
    expect(accessProblems([ev("moved_in"), ev("access_lost")], { stage: "exited_agreed", occurred_on: "2026-12-09", evidence: "x" })).toContain("exit_already_recorded");
  });
  it("reads where the chain stops and the route's continuity", () => {
    expect(accessReading([ev("reached"), ev("approved_conditional")]).gap).toBe("conditional_unfunded");
    expect(accessReading([ev("approved"), ev("timely")]).gap).toBe("timely_no_unit");
    const full = [ev("approved"), ev("timely"), ev("unit_offered"), ev("support_lapsed"), ev("support_restored"), ev("contract_signed"), ev("moved_in")];
    const r = accessReading(full);
    expect(r.gap).toBe("possessed");
    expect(r.route).toBe("recovered");
    expect(accessReading(full.filter((e) => e.stage !== "support_restored")).route).toBe("interrupted");
    expect(accessReading([ev("approved")]).route).toBe("never_effective");
    expect(r.clocks).toEqual({ credit: 1, system: 3, bodily: 3 });
  });
  it("funnel counts stages, and approved-but-not-moved-in", () => {
    const f = funnel([[ev("approved"), ev("timely")], [ev("approved"), ev("timely"), ev("unit_offered"), ev("contract_signed"), ev("moved_in")], []]);
    expect(f.cases).toBe(3);
    expect(f.stages.approved).toBe(2);
    expect(f.stages.moved_in).toBe(1);
    expect(f.approvedNotMovedIn).toBe(1);
    expect(f.gaps.not_reached).toBe(1);
  });
  it("maps onto the eight Book VII stages; a hold must precede expiry", () => {
    const t = transactionView([ev("reached"), ev("approved"), ev("unit_offered"), ev("exited_agreed")]);
    expect(t.map((x) => x.stage)).toEqual(core.TRANSACTION_STAGES);
    expect(t.find((x) => x.stage === "offer_reserve")!.events).toBe(1);
    expect(t.find((x) => x.stage === "execute")!.events).toBe(0);
    expect(holdSecuredInTime("2026-12-01", "2026-12-01")).toBe(true);
    expect(holdSecuredInTime("2026-12-02", "2026-12-01")).toBe(false);
  });
});

describe("§2 estimands and the reserve", () => {
  it("net = gains − losses", () => {
    expect(paired([true, true, false, false], [false, true, true, false])).toEqual({ gains: 1, losses: 1, net: 0 });
  });
  it("B − E ≥ cap; a claim draws down cash and exposure together; release frees exposure", () => {
    let s = runReserve([{ kind: "fund", amount: 2 * CAP_YEN }, { kind: "commit", id: "a", cap: CAP_YEN }, { kind: "commit", id: "b", cap: CAP_YEN }]);
    expect(admissible(s, CAP_YEN)).toBe("headroom");
    s = applyReserve(s, { kind: "commit", id: "c", cap: CAP_YEN });
    expect(s.denials.headroom).toBe(1);
    s = applyReserve(s, { kind: "claim", id: "a", amount: 100_000 });
    expect(s.liquid).toBe(2 * CAP_YEN - 100_000);
    expect(s.outstanding).toBe(CAP_YEN);
    expect(s.paidClaims).toBe(100_000);
    s = applyReserve(s, { kind: "release", id: "b" });
    expect(s.outstanding).toBe(0);
    expect(s.minHeadroom).toBeGreaterThanOrEqual(0);
  });
  it("a sponsor exit stops new commitments and keeps old claims payable (run-off)", () => {
    let s = runReserve([{ kind: "fund", amount: 10 * CAP_YEN }, { kind: "commit", id: "a", cap: CAP_YEN }, { kind: "sponsor_exit" }]);
    s = applyReserve(s, { kind: "commit", id: "b", cap: CAP_YEN });
    expect(s.denials.sponsorExit).toBe(1);
    s = applyReserve(s, { kind: "claim", id: "a", amount: 70_000 });
    expect(s.runOffClaims).toBe(70_000);
    expect(emptyReserve().outstanding).toBe(0);
  });
  it("reproduces the six-case construction exactly", () => {
    expect(sixCase()).toEqual({ successes: 6, committed: 1_260_000, coveringReachable: 840_000, additional: 2, residual: 2_940_000, alternativeHeadline: { successes: 6, additional: 6 } });
  });
  it("operational subtraction: equal outcomes make the platform redundant", () => {
    expect(subtractionVerdict({ moveIns: 10, cost: 5 }, { moveIns: 10, cost: 3 }).verdict).toBe("platform_redundant");
    expect(subtractionVerdict({ moveIns: 12, cost: 5 }, { moveIns: 10, cost: 3 }).verdict).toBe("platform_adds_access");
  });
});

describe("first panel (own seeds)", () => {
  const p = panel([0]);
  it("32 scenarios, 11 arms, no invariant violations", () => {
    expect(scenarios()).toHaveLength(32);
    expect(p.rows.map((r) => r.arm)).toEqual([...ARMS]);
    expect(p.conditions).toBe(32);
    expect(p.violations).toEqual([]);
  });
  it("the staffed contract equals protected CSCS exactly and costs ¥480,000 less", () => {
    expect(p.staffedIdentical).toBe(true);
    expect(p.platformCostPerRun).toBe(480_000);
  });
  it("is deterministic and paired: ordinary has zero gains and losses", () => {
    const ps = population(3);
    const a = runArm("cscs_protected", scenarios()[5], ps), b = runArm("cscs_protected", scenarios()[5], population(3));
    expect(a.M).toEqual(b.M);
    const o = p.rows.find((r) => r.arm === "ordinary")!;
    expect([o.gains, o.losses, o.net]).toEqual([0, 0, 0]);
  });
  it("approval is not access: guarantees raise approvals far more than move-ins", () => {
    const o = p.rows.find((r) => r.arm === "ordinary")!, g = p.rows.find((r) => r.arm === "guarantee")!;
    expect(g.approvals - o.approvals).toBeGreaterThan(5 * Math.max(1, g.moveIns - o.moveIns));
  });
  it("under owner capture, unprotected CSCS issues more guarantees yet delivers fewer move-ins than protected", () => {
    const c = panel([0], (s) => s.capture);
    const un = c.rows.find((r) => r.arm === "cscs_unprotected")!, pr = c.rows.find((r) => r.arm === "cscs_protected")!;
    expect(un.guarantees).toBeGreaterThan(pr.guarantees);
    expect(un.moveIns).toBeLessThan(pr.moveIns);
  });
});

describe("JA/EN dictionaries", () => {
  const leaves = (o: unknown, path = ""): [string, string][] =>
    typeof o === "string" ? [[path, o]] : Array.isArray(o) ? o.flatMap((v, i) => leaves(v, `${path}[${i}]`)) : o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k)) : [];
  it("same keys; every stage, gap, arm and error the core can emit has a label", () => {
    const en = rcDict("en"), ja = rcDict("ja");
    expect(leaves(ja).map(([k]) => k).sort()).toEqual(leaves(en).map(([k]) => k).sort());
    for (const s of core.ACCESS_STAGES) expect(ja.stage_[s], s).toBeTruthy();
    for (const a of ARMS) expect(ja.arm_[a], a).toBeTruthy();
    for (const t of core.TRANSACTION_STAGES) expect(ja.txn_[t], t).toBeTruthy();
    for (const s of core.ACCESS_STAGES) for (const r of core.REQUIRES[s] ?? []) expect(ja.err_[`requires_${r}`], r).toBeTruthy();
  });
  it("Japanese strings are translated, not copied", () => {
    const en = Object.fromEntries(leaves(rcDict("en")));
    for (const [k, v] of leaves(rcDict("ja"))) if (v === en[k]) expect(/[a-z]{3,}/.test(v), `${k}: ${v}`).toBe(false);
  });
});
