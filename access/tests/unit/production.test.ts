import { describe, expect, it } from "vitest";
import * as core from "@/lib/production/core";
import {
  ACTION_RIGHT, allocationCountermodel, capitalReading, cashTransferCountermodel, closureTest, departmentStep, disconnectionReading, franchiseWitness, Frac,
  INDUSTRY_FIXTURES, labourContent, labourCountermodel, latestStates, lineActionProblems, nonmonetaryGate, registerBelongs, selfSubstitution, STUDY_I_EXPECTED,
  studyOne, timeReturn, wdtCompute, wdtTrajectory, wdtVerdict,
} from "@/lib/production/core";
import { RESOURCE_RIGHTS } from "@/lib/constitution/core";
import { prDict } from "@/lib/production/i18n";

describe("§5 WDT diagnostic", () => {
  it("q_j = 1 − w_j(1−f)(1−a_j): retention keeps every index at one", () => {
    const p = { a: [0.98, 0.45, 0.35] as [number, number, number], wage: 18, decay: 0.01, renewal: 0, transition: 2 };
    expect(wdtTrajectory(p, 1).every((r) => r.every((q) => q === 1))).toBe(true);
    const q0 = wdtTrajectory(p, 0)[0];
    expect(q0[0]).toBeCloseTo(1 - 0.55 * 0.02, 12);
    expect(q0[2]).toBeCloseTo(1 - 0.4 * 0.65, 12);
  });
  it("the masked-bottleneck profile: mean passes, maintenance is 0.928 and fails (§11.2)", () => {
    const r = wdtCompute({ a: [0.995, 0.995, 0.82], wage: 18, decay: 0.01, renewal: 0.12, transition: 2 });
    expect(r.q0[2]).toBeCloseTo(0.928, 12);
    expect(r.maskedBottleneck).toBe(true);
    expect(r.T).toBe(false);
    expect(r.failingFunctions).toEqual(["maintenance"]);
  });
  it("reproduces Study I exactly over 384 worlds", () => {
    expect(studyOne()).toEqual(STUDY_I_EXPECTED);
  });
  it("P and WDE are inputs, never computed; WDE is not a conjunct", () => {
    const pass = { T: true, E: true, D: true, maskedBottleneck: false };
    expect(wdtVerdict(pass, "warranted", "not_observed").compound).toBe("established");
    expect(wdtVerdict(pass, "warranted", "not_observed").notes).toContain("compound_without_wde");
    expect(wdtVerdict(pass, "not_observed", "warranted").compound).toBe("open");
    expect(wdtVerdict(pass, "contradicted", "warranted").compound).toBe("not_established");
    expect(wdtVerdict({ ...pass, D: false }, "warranted", "warranted").notes).toContain("wde_without_compound");
  });
  it("the disconnection pair is read as a pair", () => {
    expect(disconnectionReading(0.1, 0.8)).toBe("asymmetric_cohort");
    expect(disconnectionReading(0.8, 0.1)).toBe("asymmetric_factory");
    expect(disconnectionReading(0.05, 0.1)).toBe("mutual_low");
    expect(disconnectionReading(0.6, 0.9)).toBe("mutual_high");
  });
});

describe("§2.6 capital-form predicates", () => {
  it("are classified separately; no score is produced", () => {
    const r = capitalReading({ wage_purchase: "contradicted", living_labour: "contradicted", control_of_renewal: "warranted", commodity_mediation: "contradicted", property_exclusion: "warranted" });
    expect(r.configurations.nonhuman_labour).toBe("consistent");
    expect(r.configurations.nonmonetary_domination).toBe("consistent");
    expect(r.configurations.automation_within_capitalism).toBe("excluded");
    expect(r.predicates.monetary_self_expansion).toBe("not_observed");
    expect(Object.values(r.configurations).every((v) => typeof v === "string")).toBe(true);
    expect(JSON.stringify(r)).not.toMatch(/score|rank/i);
  });
  it("nothing observed leaves every configuration open", () => {
    expect(Object.values(capitalReading({}).configurations)).toEqual(["open", "open", "open", "open"]);
  });
});

describe("§4 registers and two axes", () => {
  it("registers belong to one family", () => {
    expect(registerBelongs("evidence", "capture")).toBe(true);
    expect(registerBelongs("evidence", "P")).toBe(false);
    expect(registerBelongs("wdt_apart", "WDE")).toBe(true);
    expect(registerBelongs("nope", "S")).toBe(false);
  });
  it("participation and relation change are independent axes; latest observation wins", () => {
    const obs = [
      { family: "evidence", register: "contribution", disposition: "warranted" as const, created_at: "2026-01-01" },
      { family: "evidence", register: "relation_change", disposition: "warranted" as const, created_at: "2026-01-01" },
      { family: "evidence", register: "relation_change", disposition: "contradicted" as const, created_at: "2026-02-01" },
    ];
    expect(selfSubstitution(obs).reading).toBe("participation_only");
    expect(latestStates(obs, "evidence").capture).toBe("not_observed");
  });
});

describe("§9.3 rights over a line", () => {
  it("every action maps to one of the seven Book VII rights; ownership maps to none", () => {
    for (const r of Object.values(ACTION_RIGHT)) expect(RESOURCE_RIGHTS).toContain(r);
    expect(Object.values(ACTION_RIGHT)).not.toContain("own");
    expect(ACTION_RIGHT.revise_standard).toBe("revise_standard");
  });
  it("a stop needs a surviving route", () => {
    expect(lineActionProblems({ action: "stop", justification: "Unsafe" })).toEqual(["surviving_route_missing"]);
    expect(lineActionProblems({ action: "stop", justification: "Unsafe", survivingRoute: "Line B" })).toEqual([]);
    expect(lineActionProblems({ action: "repair", justification: " " })).toEqual(["justification_missing"]);
  });
});

describe("time saved is not free time returned", () => {
  it("released hours without income are not free time", () => {
    const r = timeReturn({ savedHours: 100, returnedHours: 100, reassignedHours: 0, unpaidShiftHours: 0, recapturedHours: 0, incomeMaintained: false });
    expect(r.returnedFree).toBe(0);
    expect(r.releasedUnsupported).toBe(100);
    expect(r.returnShare).toBe(0);
  });
  it("only supported, unrecaptured hours count", () => {
    const r = timeReturn({ savedHours: 100, returnedHours: 40, reassignedHours: 30, unpaidShiftHours: 5, recapturedHours: 10, incomeMaintained: true });
    expect(r.returnedFree).toBe(40);
    expect(r.unaccounted).toBe(30);
    expect(r.returnShare).toBeCloseTo(0.3, 12);
    expect(r.notes).toEqual(expect.arrayContaining(["shifted_unpaid", "recaptured", "unaccounted"]));
  });
  it("unknown income counts nothing as free", () => {
    expect(timeReturn({ savedHours: 10, returnedHours: 10, reassignedHours: 0, unpaidShiftHours: 0, recapturedHours: 0, incomeMaintained: null }).returnedFree).toBe(0);
  });
});

describe("§7 twelve conditional futures", () => {
  it("A–L, each with dependencies, limits, intervention and defeat test in EN and JA", () => {
    expect(INDUSTRY_FIXTURES.map((f) => f.scenario)).toEqual(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"]);
    for (const f of INDUSTRY_FIXTURES) for (const lang of ["en", "ja"] as const) for (const v of Object.values(f[lang])) expect(v.trim().length, `${f.scenario}`).toBeGreaterThan(0);
    for (const f of INDUSTRY_FIXTURES) expect(f.energyLimit >= 0 && f.resourceLimit >= 0).toBe(true);
  });
});

describe("§2.4 / §6.1 reproduction", () => {
  it("two departments respect energy and material limits", () => {
    const s = { K: [10, 10] as [number, number], d: [1, 1] as [number, number], r: [1, 1] as [number, number], x: [1, 0] as [number, number], Y: 10, eX: 2, eY: 1, mX: 3, mY: 1, E: 15, M: 20 };
    const r = departmentStep(s);
    expect(r.X).toBe(3);
    expect(r.K).toEqual([11, 10]);
    expect(r.feasible).toBe(false);
    expect(r.problems).toEqual(["energy_exceeded"]);
    expect(departmentStep({ ...s, E: 16 }).feasible).toBe(true);
  });
  it("an empty panel is not closure", () => {
    expect(closureTest([])).toBe("not_tested");
    expect(closureTest([{ name: "controller", renewed: true }, { name: "validation", renewed: null }])).toBe("unresolved");
    expect(closureTest([{ name: "controller", renewed: false }])).toBe("failed");
    expect(closureTest([{ name: "controller", renewed: true }])).toBe("passed_within_boundary");
  });
});

describe("§11.11 exact countermodels", () => {
  it("replacement labour content (26/11, 34/11) and (0, 0)", () => {
    expect(labourCountermodel()).toEqual({ withLabour: ["26/11", "34/11"], withoutLabour: ["0", "0"] });
    expect(String(new Frac(6, -4))).toBe("-3/2");
    expect(labourContent([[new Frac(0), new Frac(0)], [new Frac(0), new Frac(0)]], [new Frac(1), new Frac(2)]).map(String)).toEqual(["1", "2"]);
  });
  it("cash transfer: plant 8, buyers 9 each, total 80", () => {
    const c = cashTransferCountermodel();
    expect(c.after.plant).toBe(8);
    expect(c.after.buyers.every((b) => b === 9)).toBe(true);
    expect(c.totalBefore).toBe(80);
    expect(c.totalAfter).toBe(80);
  });
  it("nonmonetary gate: 6/3 versus 4 each, 48 in both", () => {
    const g = nonmonetaryGate();
    expect(g.gate.slice(0, 4)).toEqual([6, 6, 6, 6]);
    expect(g.gate.slice(4).every((x) => x === 3)).toBe(true);
    expect(g.rotate.every((x) => x === 4)).toBe(true);
    expect(g.totalGate).toBe(48);
    expect(g.totalRotate).toBe(48);
  });
  it("§7.1 allocation and §11.13 franchise", () => {
    expect(allocationCountermodel()).toEqual({ market: 20, entitlement: 100, unsold: 80, shockEntitlement: 60, shockUnmet: 40 });
    const f = franchiseWitness();
    expect(f.inclusive).toEqual({ yes: 7, of: 12, passes: true });
    expect(f.restricted).toEqual({ yes: 4, of: 9, passes: false });
  });
});

describe("JA/EN dictionaries", () => {
  const leaves = (o: unknown, path = ""): [string, string][] =>
    typeof o === "string" ? [[path, o]] : Array.isArray(o) ? o.flatMap((v, i) => leaves(v, `${path}[${i}]`)) : o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k)) : [];
  it("have the same keys, and every label the core can emit", () => {
    const en = prDict("en"), ja = prDict("ja");
    expect(leaves(ja).map(([k]) => k).sort()).toEqual(leaves(en).map(([k]) => k).sort());
    for (const fam of core.FAMILY_KEYS) { expect(ja.fam_[fam]).toBeTruthy(); for (const r of core.FAMILIES[fam]) expect(ja.reg_[r], r).toBeTruthy(); }
    for (const a of core.LINE_ACTIONS) expect(ja.act_[a]).toBeTruthy();
    for (const r of RESOURCE_RIGHTS) expect(ja.right_[r]).toBeTruthy();
    for (const c of core.CONFIGURATIONS) expect(ja.cfg_[c]).toBeTruthy();
    for (const k of Object.keys(STUDY_I_EXPECTED)) expect(ja.si_[k]).toBeTruthy();
    const notes = [wdtVerdict({ T: true, E: true, D: true, maskedBottleneck: true }, "unresolved", "warranted"), wdtVerdict({ T: true, E: true, D: true, maskedBottleneck: false }, "warranted", "not_observed")].flatMap((v) => v.notes);
    for (const n of notes) expect(ja.note_[n], n).toBeTruthy();
    for (const n of timeReturn({ savedHours: 9, returnedHours: 1, reassignedHours: 0, unpaidShiftHours: 1, recapturedHours: 1, incomeMaintained: null }).notes) expect(ja.tnote_[n], n).toBeTruthy();
  });
  it("Japanese strings are translated, not copied", () => {
    const en = Object.fromEntries(leaves(prDict("en")));
    for (const [k, v] of leaves(prDict("ja"))) {
      if (v === en[k]) expect(/[a-z]{3,}/.test(v), `${k}: ${v}`).toBe(false);
    }
  });
});
