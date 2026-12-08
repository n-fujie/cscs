/**
 * Integrated institutional comparison simulator (spec §10): mechanisms from Books I–VII and the Recourse
 * supplement in one synthetic environment.
 *
 * State variables are kept apart and never combined: credit state (marks and their age), research
 * resources (slots), productive assets (share units), labour time (necessary / saved / returned hours),
 * guarantee burden, research opportunities, and rule-revision authority. There is no composite score and
 * no objective that presumes CSCS is better: each outcome and each failure detector is reported on its
 * own, with a 95% interval across seeds and the paired difference from the control.
 *
 * Every random event is a pure function of (seed, stream, person, period, index) — common random numbers —
 * so switching a mechanism on or off never reshuffles the events everything else sees.
 *
 * This is a synthetic model designed for this build; the monograph does not specify a combined model.
 * Its results describe the model under its assumptions. They are not evidence that any institution would
 * behave this way and not a demonstration of social effect.
 */
import { crn, gini, stat, effect, type Effect, type Stat } from "@/lib/rcs/simulator";

export const MODEL_VERSION = "cscs-integrated-1.1";

export const MECHANISMS = [
  "nonConversion", "markExpiry", "collectiveGuarantee", "recourse", "scopedProtection", "rsrs",
  "collectiveAssets", "timeReturn", "ruleRevision", "dependencyDiversification", "institutionalExpiry",
] as const;
export type Mechanism = (typeof MECHANISMS)[number];
export type Flags = Partial<Record<Mechanism, boolean>>;

/** Where each mechanism comes from. */
export const MECHANISM_SOURCE: Record<Mechanism, string> = {
  nonConversion: "Book VII §2", markExpiry: "Books I–II", collectiveGuarantee: "Book I; Recourse", recourse: "Recourse After Approval",
  scopedProtection: "Book IV §7", rsrs: "Book V", collectiveAssets: "Book III §9.3; Book VII", timeReturn: "Book III §5; Book VII time dividend",
  ruleRevision: "Book I (Arendt Machine); Book VII", dependencyDiversification: "Book VI §11", institutionalExpiry: "Book VII §9",
};

export type Params = {
  n: number; incumbents: number; T: number; shockRate: number; incidentRate: number; resourcesPerCapita: number;
  automationMax: number; guarantorCap: number; vendorPull: number; vendors: number; markLife: number; staffPerPeriod: number; reviewEvery: number;
};
export const DEFAULT_PARAMS: Params = {
  n: 60, incumbents: 40, T: 24, shockRate: 0.04, incidentRate: 0.01, resourcesPerCapita: 0.3,
  automationMax: 0.5, guarantorCap: 3, vendorPull: 1.5, vendors: 4, markLife: 8, staffPerPeriod: 0, reviewEvery: 6,
};

export const OUTCOMES = [
  "moveIn", "approvalWithoutMoveIn", "tenancyLoss", "researchAccess", "newcomerAccess", "falseExclusion",
  "researchOutput", "collateralExclusion", "freeTimeReturned", "workerDiscards", "opsLostOutage", "staffHours", "exclusionaryRules",
] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** Spec §10: the eight conditions under which CSCS itself could fail. */
export const FAILURES = [
  "creditCapital", "guaranteeClassing", "assetRemonopolisation", "opportunityFixation",
  "freeTimeRecapture", "authorityConcentration", "nonHumanDependency", "cscsExpiry",
] as const;
export type Failure = (typeof FAILURES)[number];
/** A failure detector is "raised" in a run when its metric reaches this level. Thresholds are stipulated, not fitted. */
export const FAILURE_THRESHOLDS: Record<Failure, number> = {
  creditCapital: 0.5, guaranteeClassing: 0.6, assetRemonopolisation: 0.1, opportunityFixation: 0.7,
  freeTimeRecapture: 0.5, authorityConcentration: 0.3, nonHumanDependency: 0.6, cscsExpiry: 1,
};

export type RunResult = { outcomes: Record<Outcome, number | null>; failures: Record<Failure, number | null>; expiredAt: number | null };

const S = { CAP: 1, MARK0: 2, SEEK: 3, SHOCK: 4, APPROVE: 5, PROP: 6, CONTRACT: 7, MOVE: 8, TENANCY: 9, OPTIN: 10, GSEL: 11, NOISE: 12, LOT: 13, VENDOR: 14, INCIDENT: 15, BUY: 16, CREDIT0: 17 } as const;

type Person = {
  c: number; arrival: number; newcomer: boolean; marks: number[]; seeks: boolean; guarantorOptIn: boolean;
  housing: "none" | "approved" | "housed"; approvedAt: number; stage: number; everHoused: boolean; lostTenancy: boolean;
  guaranteedBy: number | null; burden: number; burdenPeriods: number;
  credit: number; slots: number; heldLast: boolean; frozen: boolean; restrictedUntil: number; excludedPeriods: number;
  units: number; wealth: number; discarded: boolean;
};

const topShare = (xs: number[], frac = 0.1) => {
  const tot = xs.reduce((a, b) => a + b, 0);
  if (tot <= 0) return 0;
  const s = [...xs].sort((a, b) => b - a);
  const k = Math.max(1, Math.round(xs.length * frac));
  return s.slice(0, k).reduce((a, b) => a + b, 0) / tot;
};
const normal = (seed: number, st: number, i: number, t: number) => {
  const u = Math.max(crn(seed, st, i, t, 0), 1e-12), v = crn(seed, st, i, t, 1);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

export function runOnce(p: Params, flags: Flags, seed: number): RunResult {
  const { n, T } = p;
  let live = true, expiredAt: number | null = null, prevFlagged = false;
  const on = (m: Mechanism) => !!flags[m] && live;
  const people: Person[] = Array.from({ length: n }, (_, i) => {
    const newcomer = i >= p.incumbents;
    return {
      c: crn(seed, S.CAP, i), arrival: newcomer ? Math.floor(((i - p.incumbents) * T) / (2 * (n - p.incumbents))) : 0, newcomer,
      marks: crn(seed, S.MARK0, i) < (newcomer ? 0.35 : 0.2) ? [-1] : [], seeks: crn(seed, S.SEEK, i) < 0.5, guarantorOptIn: crn(seed, S.OPTIN, i) < 0.5,
      housing: "none", approvedAt: -1, stage: 0, everHoused: false, lostTenancy: false, guaranteedBy: null, burden: 0, burdenPeriods: 0,
      credit: newcomer ? 0 : crn(seed, S.CREDIT0, i) * 5, slots: 0, heldLast: false, frozen: false, restrictedUntil: -1, excludedPeriods: 0,
      units: i < 12 ? 10 : 0, wealth: 0, discarded: false,
    };
  });
  const startTop = topShare(people.map((x) => x.units));
  const vendorUse = Array(p.vendors).fill(0);
  let approvals = 0, lapses = 0, staffHours = 0, output = 0, saved = 0, returned = 0, discards = 0, opsLost = 0, workerPeriods = 0;
  let persistNum = 0, persistDen = 0, authorityShares: number[] = [], rulesPassed = 0, exclusionRuleUntil = -1, burdenTotal = 0;
  const active = (x: Person, t: number) => t >= x.arrival;

  for (let t = 0; t < T; t++) {
    const a = (p.automationMax * t) / Math.max(1, T - 1);
    const markActive = (x: Person) => x.marks.some((m) => !on("markExpiry") || t - m < p.markLife) || (x.frozen && !on("scopedProtection"));
    // Wealth rank (for who gets recruited as a guarantor): lower wealth → higher pull.
    const byWealth = people.map((x, i) => [x.wealth, i] as const).sort((u, v) => u[0] - v[0] || u[1] - v[1]);
    const wealthRank = Array(n).fill(0);
    byWealth.forEach(([, i], r) => (wealthRank[i] = r / Math.max(1, n - 1)));

    people.forEach((x, i) => {
      if (!active(x, t)) return;
      // Credit shocks; a housed person may lose the tenancy unless a guarantee absorbs it (run-off keeps old guarantees).
      if (crn(seed, S.SHOCK, i, t) < p.shockRate) {
        x.marks.push(t);
        if (x.housing === "housed") {
          const covered = x.guaranteedBy !== null;
          if (crn(seed, S.TENANCY, i, t) < (covered ? 0.1 : 0.4)) { x.housing = "none"; x.lostTenancy = true; release(x); }
          else if (covered) { people[x.guaranteedBy!].burdenPeriods += 2; burdenTotal += 2; }
        }
      }
      // Book IV: a constructed incident. Without scoped protection: a broad, permanent freeze. With it: one channel, reviewed after 3 periods.
      if (crn(seed, S.INCIDENT, i, t) < p.incidentRate && !x.frozen) {
        if (on("scopedProtection")) x.restrictedUntil = t + 3; else x.frozen = true;
      }
      if (x.frozen || x.restrictedUntil > t) x.excludedPeriods++;
    });

    function release(x: Person) {
      if (x.guaranteedBy !== null) { people[x.guaranteedBy].burden--; x.guaranteedBy = null; }
    }

    // Housing access: approval, then property, contract, move-in as separate stages (Recourse After Approval).
    let staffLeft = p.staffPerPeriod;
    people.forEach((x, i) => {
      if (!active(x, t) || !x.seeks) return;
      if (x.housing === "none" && !(x.everHoused && !x.lostTenancy)) {
        const marked = markActive(x);
        let ok = false;
        if (!marked) ok = crn(seed, S.APPROVE, i, t) < 0.8;
        else if (on("collectiveGuarantee")) {
          const g = pickGuarantor(i, t);
          if (g !== null && crn(seed, S.APPROVE, i, t) < 0.7) { ok = true; x.guaranteedBy = g; people[g].burden++; }
        } else ok = crn(seed, S.APPROVE, i, t) < 0.1;
        if (ok) { x.housing = "approved"; x.approvedAt = t; x.stage = 0; approvals++; }
        return;
      }
      if (x.housing === "approved") {
        const staffed = staffLeft > 0 ? (staffLeft--, staffHours++, true) : false;
        const window = on("recourse") ? 5 : 3; // three stages, one per period: an approval lapses if any stage stalls
        const pr = [0.5 + (on("recourse") ? 0.2 : 0) + (staffed ? 0.15 : 0), 0.7 + (on("recourse") ? 0.1 : 0) + (staffed ? 0.1 : 0), 0.9][x.stage];
        if (crn(seed, [S.PROP, S.CONTRACT, S.MOVE][x.stage], i, t) < pr) {
          x.stage++;
          if (x.stage === 3) { x.housing = "housed"; x.everHoused = true; x.lostTenancy = false; return; }
        }
        if (t - x.approvedAt >= window) { x.housing = "none"; lapses++; release(x); }
      }
    });

    function pickGuarantor(i: number, t: number): number | null {
      const el = people.map((g, j) => [g, j] as const).filter(([g, j]) => j !== i && active(g, t) && g.guarantorOptIn && g.housing === "housed" && !markActive(g) && !g.frozen && g.burden < p.guarantorCap);
      if (!el.length) return null;
      const w = el.map(([, j]) => 1 + 2 * (1 - wealthRank[j]));
      let r = crn(seed, S.GSEL, i, t) * w.reduce((u, v) => u + v, 0);
      for (let k = 0; k < el.length; k++) { r -= w[k]; if (r <= 0) return el[k][1]; }
      return el[el.length - 1][1];
    }
    people.forEach((g) => { burdenTotal += g.burden; g.burdenPeriods += g.burden; });

    // Productive assets and labour time (Book III).
    const owners = people.filter((x) => x.units > 0);
    const revenue = (1 + a) * 0.1;
    let common = 0;
    owners.forEach((x) => { const r = x.units * revenue; if (on("collectiveAssets")) { x.wealth += r / 2; common += r / 2; } else x.wealth += r; });
    const act = people.filter((x) => active(x, t));
    if (common) act.forEach((x) => (x.wealth += common / act.length));
    const workers = act.filter((x) => x.units === 0 && !x.discarded);
    workers.forEach((x) => {
      saved += 40 * a; workerPeriods++;
      x.wealth += 0.2;
      if (on("timeReturn")) returned += 40 * a;
      else if (x.c < a * 0.6) { x.discarded = true; discards++; }
    });
    if (!on("timeReturn") && owners.length) owners.forEach((x) => (x.wealth += (workers.length * 40 * a * 0.01) / owners.length));
    if (!on("collectiveAssets")) {
      // A private market in shares: the richest buys from the poorest owner; without non-conversion research credit buys too.
      const sellers = people.map((x, i) => [x, i] as const).filter(([x]) => x.units > 0).sort((u, v) => u[0].wealth - v[0].wealth || v[1] - u[1]);
      const richest = people.map((x, i) => [x.wealth, i] as const).sort((u, v) => v[0] - u[0] || u[1] - v[1])[0][1];
      if (sellers.length && sellers[0][1] !== richest && crn(seed, S.BUY, 0, t) < 0.8) { sellers[0][0].units--; people[richest].units++; }
      if (!on("nonConversion")) {
        const topCredit = people.map((x, i) => [x.credit, i] as const).sort((u, v) => v[0] - u[0] || u[1] - v[1])[0][1];
        const s2 = people.map((x, i) => [x, i] as const).filter(([x, i]) => x.units > 0 && i !== topCredit).sort((u, v) => u[0].wealth - v[0].wealth || v[1] - u[1]);
        if (s2.length && crn(seed, S.BUY, 1, t) < 0.3) { s2[0][0].units--; people[topCredit].units++; }
      }
    }

    // Research opportunities (Books II, V): who gets the period's slots.
    const R = Math.max(1, Math.round(p.resourcesPerCapita * act.length));
    const eligible = people.map((x, i) => [x, i] as const).filter(([x]) =>
      active(x, t) && !x.frozen && x.restrictedUntil <= t && (on("nonConversion") || !markActive(x)) && !(exclusionRuleUntil > t && markActive(x)));
    let chosen: number[];
    if (on("rsrs")) {
      const qualified = eligible.filter(([x, i]) => x.c + 0.15 * normal(seed, S.NOISE, i, t) > 0.3);
      const lot = (u: readonly [Person, number], v: readonly [Person, number]) => crn(seed, S.LOT, u[1], t) - crn(seed, S.LOT, v[1], t);
      const fresh = qualified.filter(([x]) => x.newcomer).sort(lot).slice(0, Math.ceil(R / 4)).map(([, i]) => i);
      const rest = qualified.filter(([, i]) => !fresh.includes(i)).sort(lot).slice(0, R - fresh.length).map(([, i]) => i);
      chosen = [...fresh, ...rest];
    } else {
      chosen = eligible.map(([x, i]) => [x.credit + 0.1 * (x.c + 0.15 * normal(seed, S.NOISE, i, t)), i] as const).sort((u, v) => v[0] - u[0] || u[1] - v[1]).slice(0, R).map(([, i]) => i);
    }
    const held = new Set(chosen);
    people.forEach((x, i) => { if (x.heldLast) { persistDen++; if (held.has(i)) persistNum++; } x.heldLast = held.has(i); });
    const outage = Math.floor(T / 2);
    const biggest = vendorUse.indexOf(Math.max(...vendorUse));
    for (const i of chosen) {
      const x = people[i];
      let v: number;
      if (on("dependencyDiversification")) v = vendorUse.indexOf(Math.min(...vendorUse));
      else {
        const w = vendorUse.map((u) => (1 + u) ** p.vendorPull);
        let r = crn(seed, S.VENDOR, i, t) * w.reduce((u, z) => u + z, 0);
        v = w.findIndex((z) => (r -= z) <= 0);
        if (v < 0) v = p.vendors - 1;
      }
      if ((t === outage || t === outage + 1) && v === biggest) {
        if (on("dependencyDiversification")) v = (v + 1) % p.vendors; // the authorised alternate route
        else { opsLost++; continue; }
      }
      vendorUse[v]++;
      x.slots++; x.credit += 1; output += x.c;
    }
    if (!on("nonConversion")) people.forEach((g) => { if (g.burden) g.credit += 0.5 * g.burden; });

    // Rule revision (Book I Arendt Machine, Book VII governance) and the periodic review.
    if (t > 0 && t % p.reviewEvery === 0) {
      const voters = people.map((x, i) => [x, i] as const).filter(([x]) => active(x, t) && !x.frozen);
      let w = voters.map(([x]) => (on("nonConversion") ? 1 : 1 + 0.5 * x.credit + 0.2 * x.units));
      if (on("ruleRevision")) { const mean = w.reduce((u, v) => u + v, 0) / w.length; w = w.map((v) => Math.min(v, 1.5 * mean)); }
      authorityShares.push(topShare(w));
      const credits = voters.map(([x]) => x.credit).sort((u, v) => u - v);
      const median = credits[Math.floor(credits.length / 2)] ?? 0;
      const support = voters.reduce((s, [x], k) => s + (!markActive(x) && x.credit >= median ? w[k] : 0), 0);
      const affectedConsent = !on("ruleRevision"); // the marked are affected and do not consent
      if (support > w.reduce((u, v) => u + v, 0) / 2 && affectedConsent) { rulesPassed++; exclusionRuleUntil = on("ruleRevision") ? t + p.reviewEvery : T; }

      if (on("institutionalExpiry")) {
        const flaggedNow = [
          (gini(act.map((x) => x.credit)) ?? 0) >= FAILURE_THRESHOLDS.creditCapital,
          authorityShares[authorityShares.length - 1] >= FAILURE_THRESHOLDS.authorityConcentration,
          Math.max(...vendorUse) / Math.max(1, vendorUse.reduce((u, v) => u + v, 0)) >= FAILURE_THRESHOLDS.nonHumanDependency,
          topShare(people.map((x) => x.units)) - startTop >= FAILURE_THRESHOLDS.assetRemonopolisation,
        ].filter(Boolean).length >= 2;
        if (flaggedNow && prevFlagged) { live = false; expiredAt = t; } // run-off: existing guarantees and tenancies are kept
        prevFlagged = flaggedNow;
      }
    }
  }

  const arrived = people.filter((x) => x.arrival < T);
  const seekers = arrived.filter((x) => x.seeks);
  const housedEver = seekers.filter((x) => x.everHoused);
  const newcomers = arrived.filter((x) => x.newcomer);
  const capable = arrived.filter((x) => x.c >= 0.6);
  const g = people.filter((x) => x.burdenPeriods > 0);
  const lowHalf = g.filter((x) => wealthRankEnd(x) < 0.5);
  function wealthRankEnd(x: Person) { return people.filter((y) => y.wealth < x.wealth).length / Math.max(1, n - 1); }
  const totalOps = vendorUse.reduce((u, v) => u + v, 0);
  const anyCscs = MECHANISMS.some((m) => flags[m]);
  return {
    expiredAt,
    outcomes: {
      moveIn: seekers.length ? seekers.filter((x) => x.housing === "housed").length / seekers.length : null,
      approvalWithoutMoveIn: approvals ? lapses / approvals : null,
      tenancyLoss: housedEver.length ? housedEver.filter((x) => x.lostTenancy).length / housedEver.length : null,
      researchAccess: arrived.filter((x) => x.slots > 0).length / arrived.length,
      newcomerAccess: newcomers.length ? newcomers.filter((x) => x.slots > 0).length / newcomers.length : null,
      falseExclusion: capable.length ? capable.filter((x) => x.slots === 0).length / capable.length : null,
      researchOutput: output / T,
      collateralExclusion: people.reduce((s, x) => s + x.excludedPeriods, 0) / (n * T),
      freeTimeReturned: workerPeriods ? returned / workerPeriods : 0,
      workerDiscards: discards,
      opsLostOutage: opsLost,
      staffHours,
      exclusionaryRules: rulesPassed,
    },
    failures: {
      creditCapital: gini(arrived.map((x) => x.credit)),
      guaranteeClassing: g.length ? lowHalf.reduce((s, x) => s + x.burdenPeriods, 0) / g.reduce((s, x) => s + x.burdenPeriods, 0) : null,
      assetRemonopolisation: topShare(people.map((x) => x.units)) - startTop,
      opportunityFixation: persistDen ? persistNum / persistDen : null,
      freeTimeRecapture: saved > 0 ? 1 - returned / saved : null,
      authorityConcentration: authorityShares.length ? authorityShares.reduce((u, v) => u + v, 0) / authorityShares.length : null,
      nonHumanDependency: totalOps ? Math.max(...vendorUse) / totalOps : null,
      cscsExpiry: anyCscs ? (expiredAt !== null ? 1 : 0) : null,
    },
  };
  void burdenTotal;
}

// ---------- conditions, comparison, ablation, sensitivity ----------

const ALL: Flags = Object.fromEntries(MECHANISMS.map((m) => [m, true]));
export const CONDITIONS: Record<string, { flags: Flags; params?: Partial<Params> }> = {
  control: { flags: {} },
  staffOnly: { flags: {}, params: { staffPerPeriod: 4 } },
  /** Book VII §8 arms: the scheduler alone and the collective resource base alone, each without the rest of CSCS. */
  schedulerOnly: { flags: { rsrs: true } },
  resourceOnly: { flags: { collectiveAssets: true } },
  cscs: { flags: ALL },
  /** Stress test: CSCS without its three main safeguards. Checks that the expiry review notices a CSCS that has turned into what it opposed. */
  cscsDegraded: { flags: { ...ALL, nonConversion: false, rsrs: false, dependencyDiversification: false } },
};

export type Summary = {
  condition: string;
  outcomes: Record<Outcome, Stat>; failures: Record<Failure, Stat>;
  flagRate: Record<Failure, number | null>;
  vsControl: { outcomes: Record<Outcome, Effect>; failures: Record<Failure, Effect> };
};

const r4 = (x: number) => Math.round(x * 10000) / 10000;
function summarise(name: string, runs: RunResult[], control: RunResult[]): Summary {
  const o = (k: Outcome) => runs.map((r) => r.outcomes[k]);
  const f = (k: Failure) => runs.map((r) => r.failures[k]);
  const diff = (a: (number | null)[], b: (number | null)[]) => a.map((x, i) => (x === null || b[i] === null ? null : x - b[i]!));
  return {
    condition: name,
    outcomes: Object.fromEntries(OUTCOMES.map((k) => [k, stat(o(k))])) as Summary["outcomes"],
    failures: Object.fromEntries(FAILURES.map((k) => [k, stat(f(k))])) as Summary["failures"],
    flagRate: Object.fromEntries(FAILURES.map((k) => {
      const v = f(k).filter((x): x is number => x !== null);
      return [k, v.length ? r4(v.filter((x) => x >= FAILURE_THRESHOLDS[k]).length / v.length) : null];
    })) as Summary["flagRate"],
    vsControl: {
      outcomes: Object.fromEntries(OUTCOMES.map((k) => [k, effect(diff(o(k), control.map((r) => r.outcomes[k])))])) as Summary["vsControl"]["outcomes"],
      failures: Object.fromEntries(FAILURES.map((k) => [k, effect(diff(f(k), control.map((r) => r.failures[k])))])) as Summary["vsControl"]["failures"],
    },
  };
}

export const seedList = (count: number) => Array.from({ length: count }, (_, i) => 1000 + i);
const runs = (p: Params, c: { flags: Flags; params?: Partial<Params> }, seeds: number[]) => seeds.map((s) => runOnce({ ...p, ...c.params }, c.flags, s));

/** Control, staff-only and full CSCS on the same seeds, plus full CSCS minus each mechanism (ablation). */
export function compare(p: Params = DEFAULT_PARAMS, seeds = seedList(8)) {
  const control = runs(p, CONDITIONS.control, seeds);
  const main = Object.entries(CONDITIONS).map(([k, c]) => summarise(k, k === "control" ? control : runs(p, c, seeds), control));
  const ablation = MECHANISMS.map((m) => summarise(`cscs_without_${m}`, runs(p, { flags: { ...ALL, [m]: false } }, seeds), control));
  return { main, ablation };
}

export const SENSITIVITY: Partial<Record<keyof Params, number[]>> = {
  automationMax: [0.2, 0.5, 0.8], resourcesPerCapita: [0.15, 0.3, 0.5], guarantorCap: [2, 3, 99], vendorPull: [1, 1.5, 2.5], shockRate: [0.02, 0.04, 0.08],
};
/** One parameter at a time; control and full CSCS at each level; failure flag rates and a few outcomes. */
export function sensitivity(p: Params = DEFAULT_PARAMS, seeds = seedList(8)) {
  return Object.entries(SENSITIVITY).map(([key, levels]) => ({
    param: key as keyof Params,
    levels: levels!.map((v) => {
      const q = { ...p, [key]: v };
      const control = runs(q, CONDITIONS.control, seeds);
      const c = summarise("cscs", runs(q, CONDITIONS.cscs, seeds), control);
      const k = summarise("control", control, control);
      return { value: v, control: { flagRate: k.flagRate, moveIn: k.outcomes.moveIn.mean, falseExclusion: k.outcomes.falseExclusion.mean }, cscs: { flagRate: c.flagRate, moveIn: c.outcomes.moveIn.mean, falseExclusion: c.outcomes.falseExclusion.mean } };
    }),
  }));
}

export function simulate(p: Params = DEFAULT_PARAMS, seeds = seedList(8), withSensitivity = true) {
  return { model: MODEL_VERSION, synthetic: true, params: p, seeds, thresholds: FAILURE_THRESHOLDS, ...compare(p, seeds), sensitivity: withSensitivity ? sensitivity(p, seeds) : null };
}

/** Stable JSON (sorted keys) so a stored run can be replayed and compared by hash. */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
