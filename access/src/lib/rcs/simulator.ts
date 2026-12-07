/**
 * CSCS institutional comparison simulator (synthetic agent model).
 *
 * Compares seven institutional conditions — Individual Eligibility (the control), Collective
 * Explanation, Temporal Expiration, Opportunity Preservation, Collective Guarantee, Collective Rule
 * Revision, Human Assistance — and all CSCS conditions together, over several random seeds.
 *
 * Neutrality rules for this model:
 * - Every mechanism has an explicit cost or failure mode next to its intended effect: explanations
 *   can be gamed, expiry forgets true negative signals too, preserved places sit unused while held,
 *   guarantees can be given by collusion rings and concentrate burden, rule revision follows whoever
 *   turns out to vote, assistance has a fixed capacity.
 * - All effect sizes are parameters (SimConfig), not constants, and the sensitivity sweeps include
 *   settings at which the mechanisms have no benefit.
 * - Results are reported per metric with confidence intervals and the difference from the control.
 *   Where the control does better, the summary says so.
 *
 * This is a synthetic model. Its results describe the model under its assumptions. They are not
 * evidence that any institution would behave this way, and not a demonstration of social effect.
 */

export const MODEL_VERSION = "rcs-sim-1.0";

export type SimConfig = {
  researchers: number;
  periods: number;
  seeds: number[];
  slotsShare: number;          // places available as a share of researchers
  lotteryShare: number;        // share of free places drawn by lot among eligible applicants (0 = all by record rank)
  threshold: number;           // initial eligibility threshold on the observed record
  tenure: number;              // periods a place lasts
  recordNoise: number;         // sd of noise between true capability and the record
  advantageBias: number;       // record bonus for researchers with institutional advantage
  recordErrorRate: { advantaged: number; other: number }; // correctable documentation errors
  recordErrorSize: number;
  markPenalty: number;         // record penalty per negative mark
  failureRate: number;         // per-period chance a holder fails, times (1 - capability)
  shockRate: number;           // illness, care, displacement
  applyRate: { advantaged: number; other: number };
  substitutability: number;    // S: how far automation could replace research tasks (0..1)
  discardRate: number;         // per-period discard chance = S * s_i * discardRate
  // mechanisms: effects and costs
  explanationFixRate: number;
  explanationGaming: number;   // unqualified applicants who argue their way in
  baselineAppealSuccess: number;
  baselineAppealDelay: number; // periods; a deadline D of one period means late corrections miss the opportunity
  markExpiry: number;
  holdPeriods: number;
  resumeAfterHold: number;
  reentryWhileHeld: number;    // chance a discarded holder keeps a preserved place via another route
  guarantorCapacity: number;
  guarantorNoise: number;      // how well guarantors know true capability
  collusion: number;           // share of researchers in rings that vouch for each other regardless
  guaranteeProtection: number; // reduction in discard chance for guaranteed holders
  guarantorAcquaintances: number;
  ruleEvery: number;
  ruleStep: number;
  ruleSupermajority: number;
  ruleMaxGroupShare: number;   // 1 = no affiliation-concentration check
  turnout: { advantaged: number; other: number };
  assistanceCapacity: number;  // assisted applicants per period, share of researchers
  assistanceFixRate: number;
  assistedApplyRate: number;
  groups: number;
};

export const DEFAULT_CONFIG: SimConfig = {
  researchers: 400, periods: 24, seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  slotsShare: 0.35, lotteryShare: 0, threshold: 0.55, tenure: 4, recordNoise: 0.15, advantageBias: 0.1,
  recordErrorRate: { advantaged: 0.08, other: 0.25 }, recordErrorSize: 0.3, markPenalty: 0.15,
  failureRate: 0.15, shockRate: 0.05, applyRate: { advantaged: 0.9, other: 0.7 },
  substitutability: 0.4, discardRate: 0.25,
  explanationFixRate: 0.7, explanationGaming: 0.1, baselineAppealSuccess: 0.3, baselineAppealDelay: 3,
  markExpiry: 6, holdPeriods: 3, resumeAfterHold: 0.7, reentryWhileHeld: 0.3,
  guarantorCapacity: 3, guarantorNoise: 0.15, collusion: 0.1, guaranteeProtection: 0.3, guarantorAcquaintances: 8,
  ruleEvery: 6, ruleStep: 0.05, ruleSupermajority: 2 / 3, ruleMaxGroupShare: 0.5, turnout: { advantaged: 0.5, other: 0.3 },
  assistanceCapacity: 0.05, assistanceFixRate: 0.8, assistedApplyRate: 0.9, groups: 6,
};

export type Flags = { explanation: boolean; expiration: boolean; preservation: boolean; guarantee: boolean; ruleRevision: boolean; assistance: boolean };
const NONE: Flags = { explanation: false, expiration: false, preservation: false, guarantee: false, ruleRevision: false, assistance: false };

export const CONDITIONS: Record<string, Flags> = {
  individual_eligibility: NONE, // control
  collective_explanation: { ...NONE, explanation: true },
  temporal_expiration: { ...NONE, expiration: true },
  opportunity_preservation: { ...NONE, preservation: true },
  collective_guarantee: { ...NONE, guarantee: true },
  collective_rule_revision: { ...NONE, ruleRevision: true },
  human_assistance: { ...NONE, assistance: true },
  all_cscs: { explanation: true, expiration: true, preservation: true, guarantee: true, ruleRevision: true, assistance: true },
};

export const METRICS = {
  acquisition: { higherIsBetter: true, label: "Opportunity acquisition rate (qualified researchers who obtained a place)" },
  retention: { higherIsBetter: true, label: "Opportunity retention rate (places that lasted their term)" },
  falseExclusion: { higherIsBetter: false, label: "False exclusion rate (qualified applications denied)" },
  falseApproval: { higherIsBetter: false, label: "False approval rate (places given to unqualified applicants)" },
  reentry: { higherIsBetter: true, label: "Re-entry rate (lost a place, later obtained one)" },
  guaranteeBurdenGini: { higherIsBetter: false, label: "Guarantee burden concentration (Gini of pledges per guarantor)" },
  collusiveGuaranteeShare: { higherIsBetter: false, label: "Share of guaranteed places obtained through collusion rings" },
  ruleChangePowerConcentration: { higherIsBetter: false, label: "Rule-change power concentration (largest group's share of yes votes on adopted changes)" },
  thresholdDrift: { higherIsBetter: null, label: "Change in eligibility threshold by the end (rule revision)" },
  appealRecovery: { higherIsBetter: true, label: "Recovery after appeal (correctable denials restored before the deadline)" },
  rdtResilience: { higherIsBetter: true, label: "Opportunity resilience to RDT (time holding a place: high- vs low-substitutability qualified researchers)" },
} as const;
export type MetricKey = keyof typeof METRICS;

// ---------- PRNG ----------

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(r: () => number) {
  const u = Math.max(r(), 1e-12), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function gini(xs: number[]): number | null {
  if (xs.length < 2) return null;
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length, sum = s.reduce((a, b) => a + b, 0);
  if (sum === 0) return 0;
  let acc = 0;
  for (let i = 0; i < n; i++) acc += (2 * (i + 1) - n - 1) * s[i];
  return acc / (n * sum);
}

// ---------- one run ----------

type Agent = {
  q: number; adv: boolean; group: number; s: number; colluder: boolean;
  error: number; appealFixAt: number | null;
  marks: number[];
  hold: { start: number; pausedUntil: number | null; guarantors: number[]; collusive: boolean } | null;
  ever: boolean; lost: boolean; regained: boolean;
  pledges: number; pledgesTotal: number; heldPeriods: number;
};

export function runOnce(cfg: SimConfig, flags: Flags, seed: number): Record<MetricKey, number | null> {
  const r = mulberry32(seed);
  const N = cfg.researchers;
  const agents: Agent[] = Array.from({ length: N }, () => {
    const adv = r() < 0.4;
    const g = r() < 0.4 ? 0 : 1 + Math.floor(r() * (cfg.groups - 1)); // one large group
    return {
      q: r(), adv, group: g, s: r(), colluder: r() < cfg.collusion,
      error: r() < (adv ? cfg.recordErrorRate.advantaged : cfg.recordErrorRate.other) ? cfg.recordErrorSize : 0, appealFixAt: null,
      marks: [], hold: null, ever: false, lost: false, regained: false, pledges: 0, pledgesTotal: 0, heldPeriods: 0,
    };
  });
  const noiseFixed = agents.map(() => normal(r) * cfg.recordNoise);
  const qualified = (a: Agent) => a.q >= 0.5;
  const K = Math.round(N * cfg.slotsShare);
  let theta = cfg.threshold;
  const stats = { qApps: 0, qDenied: 0, admitted: 0, admittedUnq: 0, completions: 0, losses: 0, appealable: 0, recovered: 0, guaranteed: 0, guaranteedCollusive: 0 };
  const ruleShares: number[] = [];

  const release = (a: Agent) => { if (a.hold) for (const gi of a.hold.guarantors) agents[gi].pledges--; a.hold = null; };
  const lose = (a: Agent, t: number, mark: boolean) => { release(a); a.lost = true; stats.losses++; if (mark) a.marks.push(t); };
  const record = (a: Agent, i: number) => a.q + noiseFixed[i] + 0.5 * normal(r) * cfg.recordNoise + (a.adv ? cfg.advantageBias : 0) - a.error - cfg.markPenalty * a.marks.length;

  for (let t = 0; t < cfg.periods; t++) {
    if (flags.expiration) for (const a of agents) a.marks = a.marks.filter((m) => t - m < cfg.markExpiry);
    for (const a of agents) if (a.appealFixAt !== null && a.appealFixAt <= t) { a.error = 0; a.appealFixAt = null; }

    // 1. holders: term ends, failure, shock, discard
    for (const a of agents) {
      const h = a.hold;
      if (!h) continue;
      if (h.pausedUntil !== null) {
        if (t >= h.pausedUntil) { if (r() < cfg.resumeAfterHold) h.pausedUntil = null; else lose(a, t, false); }
        continue;
      }
      a.heldPeriods++;
      if (t - h.start >= cfg.tenure) { release(a); stats.completions++; continue; }
      if (r() < (1 - a.q) * cfg.failureRate) { lose(a, t, true); continue; }           // a true negative signal
      if (r() < cfg.shockRate) {
        if (flags.preservation) h.pausedUntil = t + cfg.holdPeriods;                  // place held, unused meanwhile
        else lose(a, t, true);                                                         // a negative mark unrelated to capability
        continue;
      }
      const protect = h.guarantors.length ? 1 - cfg.guaranteeProtection : 1;
      if (r() < cfg.substitutability * a.s * cfg.discardRate * protect) {
        if (flags.preservation && r() < cfg.reentryWhileHeld) continue;               // kept through another route
        lose(a, t, true);
      }
    }

    // 2. rule revision: proposals to lower or raise the threshold, decided by whoever turns out
    if (flags.ruleRevision && t > 0 && t % cfg.ruleEvery === 0) {
      for (const dir of [-1, 1]) {
        const yesByGroup = new Map<number, number>();
        let yes = 0, no = 0;
        agents.forEach((a, i) => {
          if (r() >= (a.adv ? cfg.turnout.advantaged : cfg.turnout.other)) return;
          const below = !a.hold && record(a, i) < theta;
          const wantsLower = below;            // outsiders want easier entry; holders and those above want less competition
          const v = dir < 0 ? wantsLower : !wantsLower;
          if (v) { yes++; yesByGroup.set(a.group, (yesByGroup.get(a.group) ?? 0) + 1); } else no++;
        });
        const top = Math.max(0, ...yesByGroup.values());
        const passes = yes + no > 0 && yes / (yes + no) >= cfg.ruleSupermajority && (yes === 0 || top / yes <= cfg.ruleMaxGroupShare);
        if (passes) { theta = Math.min(0.9, Math.max(0.2, theta + dir * cfg.ruleStep)); ruleShares.push(yes ? top / yes : 0); }
      }
    }

    // 3. applications
    const occupied = agents.filter((a) => a.hold).length;
    let free = Math.max(0, K - occupied);
    const assisted = new Set<number>();
    if (flags.assistance) {
      const cap = Math.round(N * cfg.assistanceCapacity);
      const pool = agents.map((a, i) => i).filter((i) => !agents[i].hold && !agents[i].adv);
      for (let k = 0; k < cap && pool.length; k++) assisted.add(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    }
    const applicants: number[] = [];
    agents.forEach((a, i) => {
      if (a.hold) return;
      const p = assisted.has(i) ? cfg.assistedApplyRate : a.adv ? cfg.applyRate.advantaged : cfg.applyRate.other;
      if (r() < p) applicants.push(i);
    });
    for (const i of applicants) if (assisted.has(i) && agents[i].error && r() < cfg.assistanceFixRate) agents[i].error = 0; // fixed before the deadline

    // 4. eligibility, explanation/appeal, guarantee
    const eff = new Map<number, number>();
    const viaGuarantee = new Map<number, { guarantors: number[]; collusive: boolean }>();
    for (const i of applicants) {
      const a = agents[i];
      let rec = record(a, i);
      if (rec < theta) {
        if (a.error) {
          stats.appealable++;
          if (flags.explanation && r() < cfg.explanationFixRate) { a.error = 0; rec = record(a, i); if (rec >= theta) stats.recovered++; }
          else if (!flags.explanation && a.appealFixAt === null && r() < cfg.baselineAppealSuccess) a.appealFixAt = t + cfg.baselineAppealDelay; // fixed, but after the deadline
        } else if (flags.explanation && !qualified(a) && r() < cfg.explanationGaming) rec = theta;
      }
      if (rec < theta && flags.guarantee) {
        const cands: number[] = [];
        for (let k = 0; k < cfg.guarantorAcquaintances; k++) {
          const j = Math.floor(r() * N);
          if (j === i || agents[j].pledges >= cfg.guarantorCapacity || (!agents[j].hold && record(agents[j], j) < theta)) continue;
          const g = agents[j];
          const vouch = (g.colluder && a.colluder) || a.q + normal(r) * cfg.guarantorNoise >= 0.5;
          if (vouch && !cands.includes(j)) cands.push(j);
        }
        const groups = new Set(cands.map((j) => agents[j].group));
        if (cands.length >= 2 && groups.size >= 2) {
          const chosen = cands.slice(0, 2);
          viaGuarantee.set(i, { guarantors: chosen, collusive: a.colluder && chosen.every((j) => agents[j].colluder) });
          rec = theta;
        }
      }
      eff.set(i, rec);
    }

    // 5. allocation among eligible applicants by record (the control's own ranking rule, kept in every condition)
    const ranked = applicants.filter((i) => (eff.get(i) ?? -1) >= theta).sort((x, y) => (eff.get(y)! - eff.get(x)!));
    // Part of the free places may be drawn by lot among all eligible applicants; the rest go by record rank.
    const byLot = Math.round(free * cfg.lotteryShare);
    const lotPool = [...ranked];
    const lot: number[] = [];
    for (let k = 0; k < byLot && lotPool.length; k++) lot.push(lotPool.splice(Math.floor(r() * lotPool.length), 1)[0]);
    const eligible = [...lot, ...ranked.filter((i) => !lot.includes(i))];
    const admittedSet = new Set<number>();
    for (const i of eligible) {
      if (free <= 0) break;
      const a = agents[i];
      const g = viaGuarantee.get(i);
      a.hold = { start: t, pausedUntil: null, guarantors: g?.guarantors ?? [], collusive: g?.collusive ?? false };
      if (g) { for (const j of g.guarantors) { agents[j].pledges++; agents[j].pledgesTotal++; } stats.guaranteed++; if (g.collusive) stats.guaranteedCollusive++; }
      if (a.lost) a.regained = true;
      a.ever = true;
      admittedSet.add(i);
      stats.admitted++;
      if (!qualified(a)) stats.admittedUnq++;
      free--;
    }
    for (const i of applicants) if (qualified(agents[i])) { stats.qApps++; if (!admittedSet.has(i)) stats.qDenied++; }
  }

  const q = agents.filter(qualified);
  const lostAny = agents.filter((a) => a.lost);
  const pledgers = agents.filter((a) => a.pledgesTotal > 0).map((a) => a.pledgesTotal);
  const hi = q.filter((a) => a.s >= 0.7), lo = q.filter((a) => a.s < 0.3);
  const meanHeld = (xs: Agent[]) => (xs.length ? xs.reduce((s, a) => s + a.heldPeriods, 0) / xs.length : 0);
  const div = (a: number, b: number) => (b > 0 ? a / b : null);
  return {
    acquisition: div(q.filter((a) => a.ever).length, q.length),
    retention: div(stats.completions, stats.completions + stats.losses),
    falseExclusion: div(stats.qDenied, stats.qApps),
    falseApproval: div(stats.admittedUnq, stats.admitted),
    reentry: div(lostAny.filter((a) => a.regained).length, lostAny.length),
    guaranteeBurdenGini: flags.guarantee ? gini(pledgers) : null,
    collusiveGuaranteeShare: flags.guarantee ? div(stats.guaranteedCollusive, stats.guaranteed) : null,
    ruleChangePowerConcentration: flags.ruleRevision ? (ruleShares.length ? ruleShares.reduce((a, b) => a + b, 0) / ruleShares.length : null) : null,
    thresholdDrift: flags.ruleRevision ? Math.round((theta - cfg.threshold) * 1000) / 1000 : null,
    appealRecovery: div(stats.recovered, stats.appealable),
    rdtResilience: meanHeld(lo) > 0 ? meanHeld(hi) / meanHeld(lo) : null,
  };
}

// ---------- across seeds ----------

export type Stat = { mean: number | null; ci95: [number, number] | null; n: number };

export function stat(xs: (number | null)[]): Stat {
  const v = xs.filter((x): x is number => x !== null && Number.isFinite(x));
  if (!v.length) return { mean: null, ci95: null, n: 0 };
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  if (v.length < 2) return { mean: m, ci95: null, n: v.length };
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
  const tcrit = v.length >= 30 ? 1.96 : [12.71, 4.30, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.20, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.10, 2.09, 2.09, 2.08, 2.07, 2.07, 2.06, 2.06, 2.06, 2.05, 2.05][v.length - 2] ?? 2.05;
  const h = (tcrit * sd) / Math.sqrt(v.length);
  return { mean: round(m), ci95: [round(m - h), round(m + h)], n: v.length };
}
const round = (x: number) => Math.round(x * 10000) / 10000;

export type ConditionResult = { condition: string; metrics: Record<MetricKey, Stat>; vsControl: Record<MetricKey, Stat> };

/** Paired by seed: for a given seed every condition starts from the same synthetic population. */
export function compare(cfg: SimConfig): ConditionResult[] {
  const runs: Record<string, Record<MetricKey, number | null>[]> = {};
  for (const [name, flags] of Object.entries(CONDITIONS)) runs[name] = cfg.seeds.map((s) => runOnce(cfg, flags, s));
  const keys = Object.keys(METRICS) as MetricKey[];
  return Object.keys(CONDITIONS).map((name) => ({
    condition: name,
    metrics: Object.fromEntries(keys.map((k) => [k, stat(runs[name].map((r) => r[k]))])) as Record<MetricKey, Stat>,
    vsControl: Object.fromEntries(keys.map((k) => [k, stat(runs[name].map((r, i) => {
      const c = runs.individual_eligibility[i][k];
      return r[k] === null || c === null ? null : r[k]! - c;
    }))])) as Record<MetricKey, Stat>,
  }));
}

/** Plain statements of where a condition is better or worse than the control (95% interval excludes zero). */
export function findings(results: ConditionResult[]) {
  const out: { condition: string; metric: MetricKey; direction: "better_than_control" | "worse_than_control"; diff: number }[] = [];
  for (const r of results) {
    if (r.condition === "individual_eligibility") continue;
    for (const [k, d] of Object.entries(r.vsControl) as [MetricKey, Stat][]) {
      const hib = METRICS[k].higherIsBetter;
      if (hib === null || !d.ci95 || d.mean === null) continue;
      const [lo, hi] = d.ci95;
      if (lo > 0 || hi < 0) {
        const better = hib ? lo > 0 : hi < 0;
        out.push({ condition: r.condition, metric: k, direction: better ? "better_than_control" : "worse_than_control", diff: d.mean });
      }
    }
  }
  return out;
}

export const SWEEPS: Record<string, { param: keyof SimConfig; values: number[] }> = {
  collusion: { param: "collusion", values: [0, 0.1, 0.25, 0.4] },
  substitutability: { param: "substitutability", values: [0, 0.3, 0.6, 0.9] },
  record_noise: { param: "recordNoise", values: [0.05, 0.15, 0.3] },
  guarantor_capacity: { param: "guarantorCapacity", values: [1, 3, 6] },
  allocation: { param: "lotteryShare", values: [0, 0.5, 1] },
  scarcity: { param: "slotsShare", values: [0.2, 0.35, 0.5] },
  supermajority: { param: "ruleSupermajority", values: [0.5, 0.6, 2 / 3] },
};

/** "No benefit" setting: mechanisms keep their costs but their intended effects are switched off. */
export function noBenefitConfig(cfg: SimConfig): SimConfig {
  return { ...cfg, explanationFixRate: 0, guaranteeProtection: 0, reentryWhileHeld: 0, resumeAfterHold: 0, assistanceFixRate: 0, assistedApplyRate: cfg.applyRate.other };
}

export function simulate(cfg: SimConfig, sweep: keyof typeof SWEEPS | "none" = "none") {
  const main = compare(cfg);
  const noBenefit = compare(noBenefitConfig(cfg));
  const sweeps = sweep === "none" ? [] : SWEEPS[sweep].values.map((v) => {
    const c = { ...cfg, [SWEEPS[sweep].param]: v } as SimConfig;
    const res = compare(c);
    return { param: SWEEPS[sweep].param, value: v, results: res, findings: findings(res) };
  });
  return {
    modelVersion: MODEL_VERSION,
    notice: "Synthetic agent model. Results describe this model under its stated assumptions; they are not evidence about real institutions or researchers.",
    config: cfg,
    results: main,
    findings: findings(main),
    noBenefitCheck: { description: "Same model with the mechanisms' intended effects set to zero and their costs kept.", results: noBenefit, findings: findings(noBenefit) },
    sweeps,
  };
}
