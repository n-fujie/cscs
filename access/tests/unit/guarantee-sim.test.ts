import { describe, expect, it } from "vitest";
import { fitsCaps, simulate, SimInputError, type SimInput } from "@/lib/guarantee/sim";

const base: SimInput = {
  poolYen: 4_200_000, perCaseCapYen: 300_000, contributors: 10, cases: 20, monthlyRentYen: 80_000, monthsGuaranteed: 3,
  defaultRate: 0.1, recoveryRate: 0.3, lossMode: "equal", reserveYen: 0, perContributorCapYen: 0,
};

describe("guarantee simulation", () => {
  it("never lets exposure per contract exceed the per-case cap", () => {
    const r = simulate({ ...base, monthlyRentYen: 200_000 });
    expect(r.exposurePerCaseYen).toBe(300_000);
  });
  it("never commits more than the pool", () => {
    const r = simulate({ ...base, cases: 100 });
    expect(r.committedYen).toBeLessThanOrEqual(base.poolYen);
    expect(r.coveredCases + r.uncoveredCases).toBe(100);
    expect(r.uncoveredCases).toBeGreaterThan(0);
  });
  it("is deterministic", () => {
    expect(simulate(base)).toEqual(simulate(base));
  });
  it("uses the reserve first when asked", () => {
    const r = simulate({ ...base, lossMode: "reserve_first", reserveYen: 1_000_000 });
    expect(r.reserveUsedYen).toBe(r.expectedLossYen);
    expect(r.lossPerContributorYen).toBe(0);
  });
  it("reports loss nobody can absorb when contributors are capped", () => {
    const r = simulate({ ...base, defaultRate: 1, recoveryRate: 0, lossMode: "capped", perContributorCapYen: 10_000 });
    expect(r.lossPerContributorYen).toBe(10_000);
    expect(r.unallocatedLossYen).toBe(r.expectedLossYen - 100_000);
  });
  it("rejects invalid input", () => {
    expect(() => simulate({ ...base, contributors: 0 })).toThrow(SimInputError);
    expect(() => simulate({ ...base, defaultRate: 1.5 })).toThrow(SimInputError);
    expect(() => simulate({ ...base, poolYen: -1 })).toThrow(SimInputError);
    expect(() => simulate({ ...base, cases: Number.NaN })).toThrow(SimInputError);
  });
});

describe("cap check used by the server", () => {
  it("blocks allocations over either cap", () => {
    expect(fitsCaps({ amountYen: 100, capPerCaseYen: 300, capTotalYen: 1000, activeTotalYen: 0, activeForCaseYen: 250 })).toBe("per_case");
    expect(fitsCaps({ amountYen: 100, capPerCaseYen: 300, capTotalYen: 1000, activeTotalYen: 950, activeForCaseYen: 0 })).toBe("total");
    expect(fitsCaps({ amountYen: 100, capPerCaseYen: 300, capTotalYen: 1000, activeTotalYen: 900, activeForCaseYen: 200 })).toBe("ok");
  });
});
