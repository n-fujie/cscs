/**
 * Synthetic research dataset. Every number here is generated, labelled synthetic, and
 * deterministic (seeded), so the dashboard can be demonstrated without any real person.
 * Nothing produced here may be presented as a result.
 */

export type SyntheticCase = {
  refused: boolean;
  reason: "income" | "employment" | "arrears" | "no_guarantor" | "nationality" | "unknown";
  appealed: boolean;
  corrected: boolean;
  daysToCorrection: number | null;
  opportunityLost: boolean;
  alternativeAccess: boolean;
  movedIn: boolean;
  retained30: boolean | null;
  retained90: boolean | null;
  interventionCostYen: number;
  unnecessaryInfoRemoved: boolean;
  guaranteeUsedYen: number;
  lossBorneBy: "guarantor" | "reserve" | "landlord" | "tenant" | "none";
};

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const REASONS: SyntheticCase["reason"][] = ["income", "employment", "arrears", "no_guarantor", "nationality", "unknown"];

export function syntheticCases(n = 240, seed = 20261203): SyntheticCase[] {
  const r = mulberry32(seed);
  const out: SyntheticCase[] = [];
  for (let i = 0; i < n; i++) {
    const refused = r() < 0.82;
    const appealed = refused && r() < 0.45;
    const corrected = appealed && r() < 0.5;
    const opportunityLost = refused && r() < (corrected ? 0.45 : 0.7);
    const alternativeAccess = refused && !opportunityLost ? r() < 0.6 : r() < 0.25;
    const movedIn = !refused || (corrected && !opportunityLost) || alternativeAccess;
    const retained30 = movedIn ? r() < 0.9 : null;
    const retained90 = movedIn ? (retained30 ? r() < 0.88 : false) : null;
    const guaranteeUsedYen = movedIn && r() < 0.4 ? Math.round(80_000 + r() * 220_000) : 0;
    out.push({
      refused,
      reason: REASONS[Math.floor(r() * REASONS.length)],
      appealed,
      corrected,
      daysToCorrection: corrected ? Math.round(7 + r() * 70) : null,
      opportunityLost,
      alternativeAccess,
      movedIn,
      retained30,
      retained90,
      interventionCostYen: Math.round(15_000 + r() * 120_000),
      unnecessaryInfoRemoved: r() < 0.35,
      guaranteeUsedYen,
      lossBorneBy: guaranteeUsedYen && r() < 0.15 ? (["guarantor", "reserve", "landlord", "tenant"] as const)[Math.floor(r() * 4)] : "none",
    });
  }
  return out;
}

export type Metrics = {
  n: number;
  refusals: number;
  reasons: Record<string, number>;
  appeals: number;
  medianDaysToCorrection: number | null;
  lostOpportunities: number;
  alternativeAccess: number;
  movedIn: number;
  correctedNotHoused: number;
  retained30: { yes: number; of: number };
  retained90: { yes: number; of: number };
  interventionCostYen: number;
  unnecessaryInfoRemoved: number;
  guaranteeUsedYen: number;
  lossDistribution: Record<string, number>;
};

export function metrics(cases: SyntheticCase[]): Metrics {
  const days = cases.map((c) => c.daysToCorrection).filter((d): d is number => d !== null).sort((a, b) => a - b);
  const median = days.length ? (days.length % 2 ? days[(days.length - 1) / 2] : Math.round((days[days.length / 2 - 1] + days[days.length / 2]) / 2)) : null;
  const count = <K extends string>(keys: K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  const reasons = count(REASONS);
  const loss = count(["guarantor", "reserve", "landlord", "tenant"]);
  for (const c of cases) {
    if (c.refused) reasons[c.reason]++;
    if (c.lossBorneBy !== "none") loss[c.lossBorneBy]++;
  }
  const housed = cases.filter((c) => c.movedIn);
  return {
    n: cases.length,
    refusals: cases.filter((c) => c.refused).length,
    reasons,
    appeals: cases.filter((c) => c.appealed).length,
    medianDaysToCorrection: median,
    lostOpportunities: cases.filter((c) => c.opportunityLost).length,
    alternativeAccess: cases.filter((c) => c.alternativeAccess).length,
    movedIn: housed.length,
    correctedNotHoused: cases.filter((c) => c.corrected && !c.movedIn).length,
    retained30: { yes: housed.filter((c) => c.retained30).length, of: housed.length },
    retained90: { yes: housed.filter((c) => c.retained90).length, of: housed.length },
    interventionCostYen: cases.reduce((s, c) => s + c.interventionCostYen, 0),
    unnecessaryInfoRemoved: cases.filter((c) => c.unnecessaryInfoRemoved).length,
    guaranteeUsedYen: cases.reduce((s, c) => s + c.guaranteeUsedYen, 0),
    lossDistribution: loss,
  };
}
