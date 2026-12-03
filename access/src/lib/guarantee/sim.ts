/**
 * Collective guarantee simulation (synthetic only). Deterministic: the same inputs
 * always give the same outputs, so results can be compared and tested.
 */

export type LossMode = "equal" | "reserve_first" | "capped";

export type SimInput = {
  poolYen: number;
  perCaseCapYen: number;
  contributors: number;
  cases: number;
  monthlyRentYen: number;
  monthsGuaranteed: number;
  defaultRate: number; // 0..1
  recoveryRate: number; // 0..1
  lossMode: LossMode;
  reserveYen: number;
  perContributorCapYen: number;
};

export type SimResult = {
  exposurePerCaseYen: number;
  coveredCases: number;
  uncoveredCases: number;
  committedYen: number;
  expectedLossYen: number;
  lossPerContributorYen: number;
  reserveUsedYen: number;
  unallocatedLossYen: number;
};

export class SimInputError extends Error {}

function check(cond: boolean, msg: string) {
  if (!cond) throw new SimInputError(msg);
}

export function validate(i: SimInput): void {
  for (const [k, v] of Object.entries(i)) {
    if (typeof v === "number") check(Number.isFinite(v) && v >= 0, `${k} must be a non-negative number`);
  }
  check(Number.isInteger(i.contributors) && i.contributors >= 1 && i.contributors <= 10_000, "contributors must be 1..10000");
  check(Number.isInteger(i.cases) && i.cases >= 0 && i.cases <= 100_000, "cases must be 0..100000");
  check(i.monthsGuaranteed >= 1 && i.monthsGuaranteed <= 24, "monthsGuaranteed must be 1..24");
  check(i.defaultRate <= 1 && i.recoveryRate <= 1, "rates must be between 0 and 1");
  check(i.poolYen <= 1e12 && i.monthlyRentYen <= 1e8, "amount too large");
}

export function simulate(i: SimInput): SimResult {
  validate(i);
  // Exposure per contract can never exceed the per-case cap.
  const exposurePerCaseYen = Math.min(i.monthlyRentYen * i.monthsGuaranteed, i.perCaseCapYen);
  // A contract is covered only if its full exposure fits in what is left of the pool.
  const coveredCases = exposurePerCaseYen === 0 ? i.cases : Math.min(i.cases, Math.floor(i.poolYen / exposurePerCaseYen));
  const uncoveredCases = i.cases - coveredCases;
  const committedYen = coveredCases * exposurePerCaseYen;

  const expectedLossYen = Math.round(coveredCases * i.defaultRate * exposurePerCaseYen * (1 - i.recoveryRate));

  let remaining = expectedLossYen;
  let reserveUsedYen = 0;
  if (i.lossMode === "reserve_first") {
    reserveUsedYen = Math.min(i.reserveYen, remaining);
    remaining -= reserveUsedYen;
  }
  let lossPerContributorYen = Math.ceil(remaining / i.contributors);
  if (i.lossMode === "capped") lossPerContributorYen = Math.min(lossPerContributorYen, i.perContributorCapYen);
  const absorbed = Math.min(remaining, lossPerContributorYen * i.contributors);
  const unallocatedLossYen = remaining - absorbed;

  return {
    exposurePerCaseYen,
    coveredCases,
    uncoveredCases,
    committedYen,
    expectedLossYen,
    lossPerContributorYen,
    reserveUsedYen,
    unallocatedLossYen,
  };
}

/** Would a new allocation stay within both caps? Used by the server before writing. */
export function fitsCaps(args: { amountYen: number; capPerCaseYen: number; capTotalYen: number; activeTotalYen: number; activeForCaseYen: number }): "ok" | "per_case" | "total" {
  if (args.activeForCaseYen + args.amountYen > args.capPerCaseYen) return "per_case";
  if (args.activeTotalYen + args.amountYen > args.capTotalYen) return "total";
  return "ok";
}
