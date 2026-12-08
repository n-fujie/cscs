/**
 * CSCS institutional comparison simulator (synthetic agent model), version 2.
 *
 * What changed from version 1, and why
 * - Common random numbers. Every random event (a shock, a failure, an application, a vote, a lottery
 *   draw) is a pure function of (seed, event stream, researcher, period, index). Switching a mechanism
 *   on or off no longer shifts the random sequence seen by everything else, so differences between
 *   conditions come from the mechanisms and not from a reshuffled sequence. Version 1 used one shared
 *   stream; part of the "improvement that survived with the mechanisms switched off" came from that.
 * - Every mechanism has explicit effect parameters and explicit cost parameters (PLACEBO and INERT).
 *   With effects and costs at zero a mechanism switched on gives exactly the control's result, and a
 *   test checks this for each mechanism. In version 1 three effects were not switched off by the
 *   "no benefit" setting (expiry of marks, the guarantee's admission route, and waived marks on a held
 *   place), which was the rest of the surviving improvement.
 * - Twelve factors can be set independently: resources, allocation scheme, newcomer places, holding
 *   of places, collective guarantees, guarantor burden, rule revision (ten methods), human assistance,
 *   credit expiry, collusion, technical substitutability of researchers, and institutional exclusion.
 * - The model includes ways in which CSCS itself can fail: capitalisation of collective credit,
 *   burden concentration on guarantors, guarantors turning into unrecognised workers, closed credit
 *   communities, exclusion of newcomers, concentration of rule-making power, majorities overruling
 *   minorities, rigidity from over-protection, places held idle, and capture of guarantees by rings.
 *
 * Neutrality rules
 * - No composite score and no objective that presumes CSCS is better. Each metric is reported on its
 *   own, with a 95% interval across seeds and the paired difference from the control.
 * - Ground truth (true capability, whether a rule change really reduces misclassification) is used
 *   only to measure outcomes. The simulated institutions act on noisy records and observable signals,
 *   except where a parameter states otherwise (reviewAccuracy for independent review).
 *
 * This is a synthetic model. Its results describe the model under its assumptions. They are not
 * evidence that any institution would behave this way, and not a demonstration of social effect.
 */

export const MODEL_VERSION = "rcs-sim-2.0";

export type Allocation = "rank" | "lottery" | "weighted_lottery" | "priority_newcomer";
export const ALLOCATIONS: Allocation[] = ["rank", "lottery", "weighted_lottery", "priority_newcomer"];
export type RuleMethod =
  | "simple_majority" | "supermajority" | "affected_consent" | "minority_protection" | "trial_sunset"
  | "independent_review" | "gradual" | "auto_expiry" | "revocable_delegation" | "emergency_limited";
export const RULE_METHODS: RuleMethod[] = ["simple_majority", "supermajority", "affected_consent", "minority_protection", "trial_sunset", "independent_review", "gradual", "auto_expiry", "revocable_delegation", "emergency_limited"];

export type SimConfig = {
  researchers: number;
  periods: number;
  seeds: number[];
  // ---- resources and allocation (environment: the same in every condition) ----
  slotsShare: number;          // places available as a share of the initial researchers (total resources)
  allocation: Allocation;      // how free places are given among eligible applicants
  lotteryShare: number;        // with allocation "rank": share of free places drawn by lot (version 1 parameter)
  tenure: number;              // periods a place lasts
  incumbentRenewal: number;    // chance a holder whose term ends seeks renewal (renewals come before new applicants)
  maxTerms: number;            // time-limited holding: most consecutive terms one person may hold (0 = no limit)
  resourceShock: { at: number; size: number; periods: number } | null; // a temporary loss of places
  entryRate: number;           // new researchers arriving each period, as a share of the initial number
  // ---- population and records ----
  threshold: number;           // initial eligibility threshold on the observed record
  recordNoise: number;
  advantageBias: number;       // record bonus for researchers with institutional advantage
  recordErrorRate: { advantaged: number; other: number };
  recordErrorSize: number;
  markPenalty: number;         // record penalty per negative mark
  failureRate: number;         // per-period chance a holder fails, times (1 - capability)
  shockRate: number;           // illness, care, displacement
  applyRate: { advantaged: number; other: number };
  groups: number;
  majorityShare: number;       // share of researchers in the largest group (group 0)
  minorityRecordBias: number;  // record penalty for smaller groups (documentation barriers)
  // ---- the three RDT axes, kept apart ----
  substitutability: number;    // axis 1: how far automation could replace research tasks (0..1); never removes anyone by itself
  discardRate: number;         // axis 2: economic discard rationality; per-period chance = substitutability * s_i * discardRate
  institutionalExclusion: number; // axis 3: exclusion unrelated to substitutability (loss of affiliation, access, status)
  // ---- explanation and appeal ----
  explanationFixRate: number;  // effect
  explanationGaming: number;   // cost: unqualified applicants who argue their way in
  baselineAppealSuccess: number;
  baselineAppealDelay: number;
  // ---- credit expiry ----
  markExpiry: number;          // effect: periods after which a negative mark lapses
  standingValidity: number;    // effect: periods after which standing to act as guarantor lapses without activity
  // ---- opportunity preservation ----
  holdPeriods: number;         // cost: periods a held place sits unused
  resumeAfterHold: number;     // effect
  reentryWhileHeld: number;    // effect
  shockMarkWaived: number;     // effect (0 or 1): a held place records no negative mark for the interruption
  // ---- collective guarantee ----
  guaranteeAdmits: number;     // effect (0 or 1): an effective guarantee opens the place
  guaranteeProtection: number; // effect: reduction in economic discard for guaranteed holders
  guaranteeMinGuarantors: number;
  guaranteeSlotShare: number;  // most of the free places that may go through the guarantee route (1 = no cap)
  guarantorCapacity: number;
  guarantorNoise: number;
  guarantorAcquaintances: number;
  collusion: number;           // share of researchers in rings that vouch for each other regardless
  // ---- guarantor burden (costs, measured per guarantor) ----
  guarantorHoursPerPledge: number; // hours per period per live pledge
  verificationHours: number;   // hours to assess one request, whether or not a pledge follows
  recognitionRate: number;     // share of guarantor hours recorded as recognised contribution
  guarantorLiability: number;  // chance a guarantor receives a mark when a guaranteed holder fails
  burdenFatigue: number;       // extra failure chance for a guarantor holding a place, per 10 hours of guarantee work
  burdenLimit: number;         // hours per period above which a guarantor steps back (if withdrawal is allowed)
  withdrawalAllowed: number;   // 0 or 1
  restPeriods: number;         // periods a guarantor who stepped back rests before accepting requests again
  ghostPeriods: number;        // consecutive periods of unrecognised guarantee work without a place that count as ghost work
  pledgePressure: number;      // 0 or 1. A design CSCS forbids: guarantors cannot decline (capacity doubled, no withdrawal). For failure analysis only.
  // ---- rule revision ----
  ruleMethod: RuleMethod;
  ruleEvery: number;
  ruleStep: number;            // effect
  groupBonusStep: number;      // effect: size of a group-specific record adjustment proposal
  ruleSupermajority: number;
  ruleMaxGroupShare: number;   // with "supermajority": largest group's share of yes votes (1 = no check)
  turnout: { advantaged: number; other: number };
  competitionMotive: number;   // chance an unaffected eligible voter votes to limit competition
  perceptionAccuracy: number;  // chance a sincere voter judges a proposal's real effect correctly
  trialPeriods: number;
  trialTolerance: number;
  reviewAccuracy: number;      // independent review: chance the reviewer judges correctly (0.5 = no expertise)
  sunsetPeriods: number;
  delegationRate: number;
  delegates: number;
  revokeRate: number;
  committeeSize: number;
  emergencyPeriods: number;
  // ---- human assistance ----
  assistanceCapacity: number;
  assistanceFixRate: number;   // effect
  assistedApplyRate: number;   // effect
  // ---- allocation options (Section 5) ----
  newcomerShare: number;       // effect: share of free places reserved for people who never held one
  resourceGrowthRate: number;  // effect: places added per completed term (the community creates shared resources)
  resourceCap: number;         // most resources can grow to, as a multiple of the initial amount
  resourceUpkeepHours: number; // cost: member hours per added place per period
};

export const DEFAULT_CONFIG: SimConfig = {
  researchers: 400, periods: 24, seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  slotsShare: 0.35, allocation: "rank", lotteryShare: 0, tenure: 4, incumbentRenewal: 0.5, maxTerms: 0, resourceShock: null, entryRate: 0.02,
  threshold: 0.55, recordNoise: 0.15, advantageBias: 0.1, recordErrorRate: { advantaged: 0.08, other: 0.25 }, recordErrorSize: 0.3, markPenalty: 0.15,
  failureRate: 0.15, shockRate: 0.05, applyRate: { advantaged: 0.9, other: 0.7 }, groups: 6, majorityShare: 0.6, minorityRecordBias: 0.05,
  substitutability: 0.4, discardRate: 0.25, institutionalExclusion: 0.01,
  explanationFixRate: 0.7, explanationGaming: 0.1, baselineAppealSuccess: 0.3, baselineAppealDelay: 3,
  markExpiry: 6, standingValidity: 8,
  holdPeriods: 3, resumeAfterHold: 0.7, reentryWhileHeld: 0.3, shockMarkWaived: 1,
  guaranteeAdmits: 1, guaranteeProtection: 0.3, guaranteeMinGuarantors: 2, guaranteeSlotShare: 1, guarantorCapacity: 3, guarantorNoise: 0.15, guarantorAcquaintances: 8, collusion: 0.1,
  guarantorHoursPerPledge: 4, verificationHours: 1, recognitionRate: 0.5, guarantorLiability: 0.1, burdenFatigue: 0.01, burdenLimit: 10, withdrawalAllowed: 1, restPeriods: 2, ghostPeriods: 4, pledgePressure: 0,
  ruleMethod: "supermajority", ruleEvery: 6, ruleStep: 0.05, groupBonusStep: 0.05, ruleSupermajority: 2 / 3, ruleMaxGroupShare: 0.5,
  turnout: { advantaged: 0.5, other: 0.3 }, competitionMotive: 0.5, perceptionAccuracy: 0.6, trialPeriods: 4, trialTolerance: 0.05, reviewAccuracy: 0.75,
  sunsetPeriods: 6, delegationRate: 0.6, delegates: 5, revokeRate: 0.3, committeeSize: 5, emergencyPeriods: 3,
  assistanceCapacity: 0.05, assistanceFixRate: 0.8, assistedApplyRate: 0.9,
  newcomerShare: 0.25, resourceGrowthRate: 0.1, resourceCap: 1.5, resourceUpkeepHours: 2,
};

export const MECHANISMS = ["explanation", "expiration", "preservation", "guarantee", "ruleRevision", "assistance", "newcomerQuota", "resourceAddition"] as const;
export type Mechanism = (typeof MECHANISMS)[number];
export type Flags = Record<Mechanism, boolean>;
export const NONE: Flags = { explanation: false, expiration: false, preservation: false, guarantee: false, ruleRevision: false, assistance: false, newcomerQuota: false, resourceAddition: false };
/** The six mechanisms of Phase 2 CSCS. Newcomer places and resource addition are Section 5 options, compared separately. */
export const CSCS_MECHANISMS: Mechanism[] = ["explanation", "expiration", "preservation", "guarantee", "ruleRevision", "assistance"];

export const CONDITIONS: Record<string, Flags> = {
  individual_eligibility: NONE, // control
  collective_explanation: { ...NONE, explanation: true },
  temporal_expiration: { ...NONE, expiration: true },
  opportunity_preservation: { ...NONE, preservation: true },
  collective_guarantee: { ...NONE, guarantee: true },
  collective_rule_revision: { ...NONE, ruleRevision: true },
  human_assistance: { ...NONE, assistance: true },
  all_cscs: { ...NONE, explanation: true, expiration: true, preservation: true, guarantee: true, ruleRevision: true, assistance: true },
};

/** Settings that set a mechanism's intended effects to zero and keep its costs. */
export const PLACEBO: Record<Mechanism, (c: SimConfig) => Partial<SimConfig>> = {
  explanation: () => ({ explanationFixRate: 0 }),
  expiration: () => ({ markExpiry: 1e9, standingValidity: 1e9 }),
  preservation: () => ({ resumeAfterHold: 0, reentryWhileHeld: 0, shockMarkWaived: 0 }),
  guarantee: () => ({ guaranteeAdmits: 0, guaranteeProtection: 0 }),
  ruleRevision: () => ({ ruleStep: 0, groupBonusStep: 0 }),
  assistance: (c) => ({ assistanceFixRate: 0, assistedApplyRate: c.applyRate.other }),
  newcomerQuota: () => ({ newcomerShare: 0 }),
  resourceAddition: () => ({ resourceGrowthRate: 0 }),
};
/** Effects and costs both zero: the mechanism switched on must then reproduce the control exactly. */
export const INERT: Record<Mechanism, (c: SimConfig) => Partial<SimConfig>> = {
  explanation: (c) => ({ ...PLACEBO.explanation(c), explanationGaming: 0 }),
  expiration: (c) => PLACEBO.expiration(c),
  preservation: (c) => ({ ...PLACEBO.preservation(c), holdPeriods: 0 }),
  guarantee: (c) => ({ ...PLACEBO.guarantee(c), verificationHours: 0 }),
  ruleRevision: (c) => PLACEBO.ruleRevision(c),
  assistance: (c) => PLACEBO.assistance(c),
  newcomerQuota: (c) => PLACEBO.newcomerQuota(c),
  resourceAddition: (c) => ({ ...PLACEBO.resourceAddition(c), resourceUpkeepHours: 0 }),
};

type MetricDef = { higherIsBetter: boolean | null; label: string; family: "outcome" | "failure_mode" | "rules" | "cost" };
export const METRICS = {
  acquisition: { higherIsBetter: true, family: "outcome", label: "Opportunity acquisition rate (qualified researchers who obtained a place)" },
  newcomerAcquisition: { higherIsBetter: true, family: "outcome", label: "Newcomer acquisition (qualified researchers who arrived later and obtained a place)" },
  retention: { higherIsBetter: true, family: "outcome", label: "Opportunity retention rate (places that lasted their term)" },
  falseExclusion: { higherIsBetter: false, family: "outcome", label: "False exclusion rate (qualified applications denied)" },
  falseApproval: { higherIsBetter: false, family: "outcome", label: "False approval rate (places given to unqualified applicants)" },
  reentry: { higherIsBetter: true, family: "outcome", label: "Re-entry rate (lost a place, later obtained one)" },
  appealRecovery: { higherIsBetter: true, family: "outcome", label: "Recovery after appeal (correctable denials restored before the deadline)" },
  minorityGap: { higherIsBetter: false, family: "outcome", label: "Minority gap (acquisition of qualified majority members minus that of qualified minority members)" },
  rdtResilience: { higherIsBetter: true, family: "outcome", label: "RDT resilience (time holding a place: high- vs low-substitutability qualified researchers)" },
  exclusionLosses: { higherIsBetter: false, family: "outcome", label: "Places lost to institutional exclusion or economic discard, per researcher" },
  creditCapitalization: { higherIsBetter: false, family: "failure_mode", label: "Credit capitalisation (share of pledges given by the top 10% of guarantors)" },
  guaranteeBurdenGini: { higherIsBetter: false, family: "failure_mode", label: "Guarantor burden concentration (Gini of guarantee hours)" },
  ghostGuarantorRate: { higherIsBetter: false, family: "failure_mode", label: "Ghost-worker guarantors (share of guarantors with sustained unrecognised guarantee work and no place)" },
  guarantorLossRate: { higherIsBetter: false, family: "failure_mode", label: "Guarantors who lost their own place while pledging (share of guarantors who held one)" },
  guarantorReturnRate: { higherIsBetter: true, family: "failure_mode", label: "Guarantors who stepped back and later pledged again" },
  collusiveGuaranteeShare: { higherIsBetter: false, family: "failure_mode", label: "Share of guaranteed places obtained through collusion rings" },
  incumbentPersistence: { higherIsBetter: false, family: "failure_mode", label: "Closed class (share of final places held by people who already held one in the first quarter)" },
  idleCapacity: { higherIsBetter: false, family: "failure_mode", label: "Held-idle capacity (share of place-periods held but unused)" },
  ruleChangePowerConcentration: { higherIsBetter: false, family: "rules", label: "Rule-change power concentration (largest group's or delegate's share of yes weight on adopted changes)" },
  thresholdDrift: { higherIsBetter: null, family: "rules", label: "Change in eligibility threshold by the end" },
  ruleChanges: { higherIsBetter: null, family: "rules", label: "Adopted rule changes (a count; frequency is not success)" },
  ruleModifiability: { higherIsBetter: true, family: "rules", label: "Modifiability (share of beneficial proposals adopted)" },
  harmfulAdoption: { higherIsBetter: false, family: "rules", label: "Harmful adoption (share of harmful proposals adopted)" },
  minorityHarmAdoption: { higherIsBetter: false, family: "rules", label: "Minority harm adopted (share of proposals that disadvantage a minority that were adopted)" },
  ruleReversals: { higherIsBetter: false, family: "rules", label: "Instability (reversals and reverted changes per adopted change)" },
  guarantorHours: { higherIsBetter: null, family: "cost", label: "Guarantor hours per guaranteed place" },
  addedResources: { higherIsBetter: null, family: "cost", label: "Resources added by the community (final places / initial places)" },
} as const satisfies Record<string, MetricDef>;
export type MetricKey = keyof typeof METRICS;
export const CORE_OUTCOMES: MetricKey[] = ["acquisition", "newcomerAcquisition", "retention", "falseExclusion", "falseApproval", "reentry", "appealRecovery", "minorityGap", "rdtResilience", "exclusionLosses", "incumbentPersistence", "idleCapacity"];

// ---------- random numbers ----------

/** Version 1 generator, kept for callers that need a simple stream. */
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

function fmix(h: number) {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
/** Common random number: a pure function of its arguments, uniform in [0, 1). */
export function crn(seed: number, stream: number, i: number, t = 0, k = 0): number {
  let h = fmix((seed ^ 0x9e3779b9) >>> 0);
  h = fmix(h ^ Math.imul(stream + 1, 0x27d4eb2f));
  h = fmix(h ^ Math.imul(i + 1, 0x165667b1));
  h = fmix(h ^ Math.imul(t + 7, 0x61c88647));
  h = fmix(h ^ Math.imul(k + 13, 0x2545f491));
  return h / 4294967296;
}
function crnNormal(seed: number, stream: number, i: number, t = 0, k = 0) {
  const u = Math.max(crn(seed, stream, i, t, 2 * k), 1e-12), v = crn(seed, stream, i, t, 2 * k + 1);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const ST = { INIT: 1, NOISE: 2, APPLY: 3, FAIL: 4, SHOCK: 5, RESUME: 6, ECON: 7, EXCL: 8, REENTRY: 9, EXPLAIN: 10, APPEAL: 11, GAMING: 12, GACQ: 13, GVOUCH: 14, LOT: 15, ASSIST: 16, ASSISTFIX: 17, VOTE: 18, TURNOUT: 19, PROPOSAL: 20, REVIEW: 21, DELEG: 22, REVOKE: 23, COMMITTEE: 24, LIAB: 25, RENEW: 26, PERCEIVE: 27 } as const;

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

type Hold = { start: number; termStart: number; terms: number; pausedUntil: number | null; guarantors: number[]; collusive: boolean };
type Agent = {
  q: number; adv: boolean; group: number; s: number; colluder: boolean; arrival: number; noise: number;
  error: number; appealFixAt: number | null; marks: number[];
  hold: Hold | null; ever: boolean; firstHeld: number; lastActive: number; lost: boolean; regained: boolean; heldPeriods: number;
  pledges: number; pledgesTotal: number; hours: number; unrecognisedStreak: number; ghost: boolean;
  restingUntil: number; steppedBack: boolean; returned: boolean; lostWhilePledging: boolean; heldWhilePledging: boolean;
};
export type RunResult = Record<MetricKey, number | null>;

export function runOnce(cfg: SimConfig, flags: Partial<Flags>, seed: number): RunResult {
  const F: Flags = { ...NONE, ...flags };
  const N = cfg.researchers, T = cfg.periods;
  const E = Math.round(N * cfg.entryRate);
  const M = N + E * T;
  const agents: Agent[] = Array.from({ length: M }, (_, i) => {
    const u = (k: number) => crn(seed, ST.INIT, i, 0, k);
    const adv = u(1) < 0.4;
    const group = u(2) < cfg.majorityShare ? 0 : 1 + Math.floor(u(3) * Math.max(1, cfg.groups - 1));
    return {
      q: u(0), adv, group: Math.min(group, Math.max(0, cfg.groups - 1)), s: u(4), colluder: u(5) < cfg.collusion, arrival: i < N ? 0 : 1 + Math.floor((i - N) / Math.max(1, E)),
      noise: crnNormal(seed, ST.INIT, i, 0, 10) * cfg.recordNoise,
      error: u(6) < (adv ? cfg.recordErrorRate.advantaged : cfg.recordErrorRate.other) ? cfg.recordErrorSize : 0, appealFixAt: null, marks: [],
      hold: null, ever: false, firstHeld: -1, lastActive: -1e9, lost: false, regained: false, heldPeriods: 0,
      pledges: 0, pledgesTotal: 0, hours: 0, unrecognisedStreak: 0, ghost: false, restingUntil: -1, steppedBack: false, returned: false, lostWhilePledging: false, heldWhilePledging: false,
    };
  });
  const qualified = (a: Agent) => a.q >= 0.5;
  const K0 = Math.round(N * cfg.slotsShare);
  let resources = K0;
  let theta = cfg.threshold;
  const bonus = Array(Math.max(1, cfg.groups)).fill(0);
  const st = {
    qApps: 0, qDenied: 0, admitted: 0, admittedUnq: 0, completions: 0, losses: 0, appealable: 0, recovered: 0, guaranteed: 0, guaranteedCollusive: 0,
    exclusionLosses: 0, slotPeriods: 0, idlePeriods: 0, guaranteeHours: 0, upkeepHours: 0,
    proposals: 0, beneficial: 0, beneficialAdopted: 0, harmful: 0, harmfulAdopted: 0, minorityHarm: 0, minorityHarmAdopted: 0, adopted: 0, reversals: 0,
  };
  const powerShares: number[] = [];
  const hist = { apps: Array(T).fill(0), denied: Array(T).fill(0), admits: Array(T).fill(0), failsByStart: Array(T).fill(0) };
  type Change = { kind: "threshold" | "bonus"; group: number; delta: number; at: number; trialUntil?: number; revertAt?: number; pre?: { denial: number; fail: number } };
  const live: Change[] = [];
  let lastDir = 0;
  const active = (t: number) => N + E * t; // agents with index < active(t) have arrived

  const baseRecord = (a: Agent) => a.q + a.noise + (a.adv ? cfg.advantageBias : 0) + (a.group > 0 ? -cfg.minorityRecordBias : 0) - a.error - cfg.markPenalty * a.marks.length;
  const record = (a: Agent, i: number, t: number, k: number) => baseRecord(a) + bonus[a.group] + 0.5 * crnNormal(seed, ST.NOISE, i, t, k) * cfg.recordNoise;
  const release = (a: Agent) => { if (a.hold) for (const g of a.hold.guarantors) agents[g].pledges--; a.hold = null; };
  const lose = (a: Agent, t: number, mark: boolean) => {
    if (a.pledges > 0) a.lostWhilePledging = true;
    release(a); a.lost = true; st.losses++; if (mark) a.marks.push(t);
  };
  const standing = (a: Agent, t: number) => a.hold !== null || (F.expiration ? a.lastActive >= t - cfg.standingValidity : a.ever);
  const capacity = cfg.pledgePressure ? cfg.guarantorCapacity * 2 : cfg.guarantorCapacity;

  const applyChange = (c: { kind: "threshold" | "bonus"; group: number; delta: number }, sign = 1) => {
    if (c.kind === "threshold") theta = Math.min(0.9, Math.max(0.2, theta + sign * c.delta));
    else bonus[c.group] = Math.max(-0.3, Math.min(0.3, bonus[c.group] + sign * c.delta));
  };
  const rate = (num: number[], den: number[], from: number, to: number) => {
    let n = 0, d = 0;
    for (let x = Math.max(0, from); x < Math.min(to, T); x++) { n += num[x]; d += den[x]; }
    return d > 0 ? n / d : 0;
  };

  for (let t = 0; t < T; t++) {
    const A = Math.min(M, active(t));
    if (F.expiration) for (let i = 0; i < A; i++) { const a = agents[i]; if (a.marks.length) a.marks = a.marks.filter((m) => t - m < cfg.markExpiry); }
    for (let i = 0; i < A; i++) { const a = agents[i]; if (a.appealFixAt !== null && a.appealFixAt <= t) { a.error = 0; a.appealFixAt = null; } }
    const shockNow = cfg.resourceShock && t >= cfg.resourceShock.at && t < cfg.resourceShock.at + cfg.resourceShock.periods;
    const K = Math.max(0, Math.round(resources * (shockNow ? 1 - cfg.resourceShock!.size : 1)));
    let completionsNow = 0;

    // 1. holders: renewal or completion, failure, shock, discard (economic) and institutional exclusion
    for (let i = 0; i < A; i++) {
      const a = agents[i], h = a.hold;
      if (!h) continue;
      st.slotPeriods++;
      if (h.pausedUntil !== null) {
        st.idlePeriods++;
        if (t >= h.pausedUntil) {
          if (crn(seed, ST.RESUME, i, t) < cfg.resumeAfterHold) h.pausedUntil = null;
          else lose(a, t, !cfg.shockMarkWaived);
        }
        continue;
      }
      a.heldPeriods++; a.lastActive = t;
      if (a.pledges > 0) a.heldWhilePledging = true;
      if (t - h.termStart >= cfg.tenure) {
        const canRenew = cfg.maxTerms === 0 || h.terms < cfg.maxTerms;
        if (canRenew && crn(seed, ST.RENEW, i, t) < cfg.incumbentRenewal && record(a, i, t, 3) >= theta) { h.termStart = t; h.terms++; }
        else { release(a); st.completions++; completionsNow++; continue; }
      }
      const fatigue = a.pledges > 0 ? cfg.burdenFatigue * (a.pledges * cfg.guarantorHoursPerPledge) / 10 : 0;
      if (crn(seed, ST.FAIL, i, t) < (1 - a.q) * cfg.failureRate + fatigue) {
        hist.failsByStart[h.start]++;
        h.guarantors.forEach((g, k) => { if (crn(seed, ST.LIAB, i, t, k) < cfg.guarantorLiability) agents[g].marks.push(t); });
        lose(a, t, true); continue;
      }
      if (crn(seed, ST.SHOCK, i, t) < cfg.shockRate) {
        if (F.preservation && cfg.holdPeriods > 0) h.pausedUntil = t + cfg.holdPeriods;
        else if (F.preservation && crn(seed, ST.RESUME, i, t) < cfg.resumeAfterHold) { /* resumed at once */ }
        else lose(a, t, !(F.preservation && cfg.shockMarkWaived));
        continue;
      }
      const protect = h.guarantors.length ? 1 - cfg.guaranteeProtection : 1;
      const econ = crn(seed, ST.ECON, i, t) < cfg.substitutability * a.s * cfg.discardRate * protect;
      const excl = crn(seed, ST.EXCL, i, t) < cfg.institutionalExclusion * (a.adv ? 0.5 : 1);
      if (econ || excl) {
        if (F.preservation && crn(seed, ST.REENTRY, i, t) < cfg.reentryWhileHeld) continue;
        st.exclusionLosses++;
        lose(a, t, true);
      }
    }

    // 2. guarantor burden: hours, recognition, stepping back and rest
    for (let i = 0; i < A; i++) {
      const a = agents[i];
      if (a.pledges <= 0) { a.unrecognisedStreak = 0; continue; }
      const hrs = a.pledges * cfg.guarantorHoursPerPledge;
      a.hours += hrs; st.guaranteeHours += hrs;
      const unrecognised = hrs * (1 - cfg.recognitionRate);
      if (unrecognised > 0 && !a.hold) { a.unrecognisedStreak++; if (a.unrecognisedStreak >= cfg.ghostPeriods) a.ghost = true; } else a.unrecognisedStreak = 0;
      if (!cfg.pledgePressure && cfg.withdrawalAllowed && hrs > cfg.burdenLimit) {
        // steps back from one pledge: the beneficiary keeps the place but loses the guarantee's protection
        for (let j = 0; j < A; j++) {
          const h = agents[j].hold;
          if (h && h.guarantors.includes(i)) { h.guarantors = h.guarantors.filter((g) => g !== i); a.pledges--; break; }
        }
        a.steppedBack = true; a.restingUntil = t + cfg.restPeriods;
      }
    }

    // 3. rule revision
    if (F.ruleRevision) {
      for (let c = live.length - 1; c >= 0; c--) {
        const ch = live[c];
        if (ch.trialUntil !== undefined && t >= ch.trialUntil) {
          // keep a trial change only if observable signals (denials, failures of those admitted) did not worsen
          const denial = rate(hist.denied, hist.apps, ch.at, t), fail = rate(hist.failsByStart, hist.admits, ch.at, t);
          if (ch.pre && (denial > ch.pre.denial + cfg.trialTolerance || fail > ch.pre.fail + cfg.trialTolerance)) { applyChange(ch, -1); st.reversals++; }
          live.splice(c, 1);
        } else if (ch.revertAt !== undefined && t >= ch.revertAt) {
          applyChange(ch, -1); st.reversals++; live.splice(c, 1);
        }
      }
      if (cfg.ruleMethod === "emergency_limited" && cfg.resourceShock && t === cfg.resourceShock.at && cfg.ruleStep > 0) {
        // a small committee rations by raising the threshold, without a vote, for a limited time
        const ch: Change = { kind: "threshold", group: 0, delta: cfg.ruleStep, at: t, revertAt: t + cfg.emergencyPeriods };
        applyChange(ch); live.push(ch); st.adopted++;
        const committee: number[] = [];
        for (let i = 0; i < A && committee.length < cfg.committeeSize; i++) if (agents[i].hold && crn(seed, ST.COMMITTEE, i, t) < 0.2) committee.push(agents[i].group);
        const top = Math.max(0, ...[...new Set(committee)].map((g) => committee.filter((x) => x === g).length));
        powerShares.push(committee.length ? top / committee.length : 1);
      }
      if (t > 0 && t % cfg.ruleEvery === 0) {
        const minority = 1 + Math.floor(crn(seed, ST.PROPOSAL, 0, t) * Math.max(1, cfg.groups - 1));
        const proposals = [
          { kind: "threshold" as const, group: 0, delta: -cfg.ruleStep },
          { kind: "threshold" as const, group: 0, delta: cfg.ruleStep },
          { kind: "bonus" as const, group: 0, delta: cfg.groupBonusStep },
          { kind: "bonus" as const, group: Math.min(minority, bonus.length - 1), delta: cfg.groupBonusStep },
        ];
        proposals.forEach((p, k) => {
          const recs: number[] = [];
          for (let i = 0; i < A; i++) recs.push(baseRecord(agents[i]));
          const elig = (i: number, after: boolean) => {
            const a = agents[i];
            const th = p.kind === "threshold" && after ? Math.min(0.9, Math.max(0.2, theta + p.delta)) : theta;
            const b = bonus[a.group] + (p.kind === "bonus" && after && p.group === a.group ? p.delta : 0);
            return recs[i] + b >= th;
          };
          // ground truth, used only to measure outcomes: does the change reduce misclassification?
          let errBefore = 0, errAfter = 0, eligB = 0, eligA = 0;
          const grp = { majB: 0, majA: 0, majN: 0, minB: 0, minA: 0, minN: 0 };
          const before: boolean[] = [], after: boolean[] = [];
          for (let i = 0; i < A; i++) {
            const a = agents[i], b0 = elig(i, false), b1 = elig(i, true);
            before.push(b0); after.push(b1);
            if (b0 !== qualified(a)) errBefore++;
            if (b1 !== qualified(a)) errAfter++;
            if (b0) eligB++;
            if (b1) eligA++;
            if (a.group === 0) { grp.majN++; if (b0) grp.majB++; if (b1) grp.majA++; } else { grp.minN++; if (b0) grp.minB++; if (b1) grp.minA++; }
          }
          const beneficial = errAfter < errBefore, harmful = errAfter > errBefore;
          // observable to the institution: whether minority eligibility falls relative to the majority's
          const dMaj = grp.majN ? (grp.majA - grp.majB) / grp.majN : 0, dMin = grp.minN ? (grp.minA - grp.minB) / grp.minN : 0;
          const harmsMinority = dMin < dMaj - 1e-9;
          const prefs: (1 | -1 | 0)[] = [];
          for (let i = 0; i < A; i++) {
            const a = agents[i];
            let pref: 1 | -1 | 0 = 0;
            if (after[i] && !before[i]) pref = 1;
            else if (!after[i] && before[i]) pref = -1;
            else if ((a.hold || before[i]) && crn(seed, ST.VOTE, i, t, k) < cfg.competitionMotive) pref = eligA < eligB ? 1 : eligA > eligB ? -1 : 0;
            else if (beneficial || harmful) pref = (beneficial === (crn(seed, ST.PERCEIVE, i, t, k) < cfg.perceptionAccuracy)) ? 1 : -1;
            prefs.push(pref);
          }
          let yes = 0, no = 0, affYes = 0, affN = 0, minYes = 0, minN = 0, weightYes = 0, weightNo = 0, topDelegate = 0;
          const yesByGroup = new Map<number, number>();
          const turnsOut = (i: number) => crn(seed, ST.TURNOUT, i, t, k) < (agents[i].adv ? cfg.turnout.advantaged : cfg.turnout.other);
          if (cfg.ruleMethod === "revocable_delegation") {
            const dels = Array.from({ length: A }, (_, i) => i).sort((x, y) => recs[y] - recs[x] || x - y).slice(0, Math.min(cfg.delegates, A));
            const weight = new Map<number, number>(dels.map((d) => [d, 1]));
            for (let i = 0; i < A; i++) {
              if (weight.has(i)) continue;
              if (crn(seed, ST.DELEG, i, 0) < cfg.delegationRate) {
                const same = dels.filter((d) => agents[d].group === agents[i].group);
                const pool = same.length ? same : dels;
                const d = pool[Math.floor(crn(seed, ST.DELEG, i, 1) * pool.length)];
                if (prefs[d] !== prefs[i] && prefs[i] !== 0 && crn(seed, ST.REVOKE, i, t, k) < cfg.revokeRate) { if (prefs[i] > 0) weightYes++; else weightNo++; }
                else weight.set(d, (weight.get(d) ?? 0) + 1);
              } else if (turnsOut(i)) { if (prefs[i] > 0) weightYes++; else if (prefs[i] < 0) weightNo++; }
            }
            for (const [d, w] of weight) { if (prefs[d] > 0) { weightYes += w; topDelegate = Math.max(topDelegate, w); } else if (prefs[d] < 0) weightNo += w; }
          } else {
            for (let i = 0; i < A; i++) {
              if (!turnsOut(i) || prefs[i] === 0) continue;
              if (prefs[i] > 0) { yes++; yesByGroup.set(agents[i].group, (yesByGroup.get(agents[i].group) ?? 0) + 1); } else no++;
              if (!after[i] && before[i]) { affN++; if (prefs[i] > 0) affYes++; }
              if (agents[i].group > 0) { minN++; if (prefs[i] > 0) minYes++; }
            }
          }
          const share = cfg.ruleMethod === "revocable_delegation" ? (weightYes + weightNo > 0 ? weightYes / (weightYes + weightNo) : 0) : (yes + no > 0 ? yes / (yes + no) : 0);
          const majority = share > 0.5;
          const topGroup = Math.max(0, ...yesByGroup.values());
          let adopt = false, delta = p.delta, trial = false, sunset = false;
          switch (cfg.ruleMethod) {
            case "simple_majority": adopt = majority; break;
            case "supermajority": case "emergency_limited": adopt = share >= cfg.ruleSupermajority && (yes === 0 || topGroup / yes <= cfg.ruleMaxGroupShare); break;
            case "affected_consent": adopt = majority && (affN === 0 || affYes / affN >= 0.5); break;
            case "minority_protection": adopt = majority && (!harmsMinority || (minN > 0 && minYes / minN >= 0.5)); break;
            case "trial_sunset": adopt = majority; trial = true; break;
            case "independent_review": {
              const right = crn(seed, ST.REVIEW, k, t) < cfg.reviewAccuracy;
              adopt = majority && !(harmful ? right : beneficial ? !right : false); break;
            }
            case "gradual": adopt = majority; delta = p.delta / 2; break;
            case "auto_expiry": adopt = majority; sunset = true; break;
            case "revocable_delegation": adopt = majority; break;
          }
          if (delta === 0) adopt = false; // a change of size zero is not a change (inert setting)
          st.proposals++;
          if (beneficial) st.beneficial++;
          if (harmful) st.harmful++;
          if (harmsMinority) st.minorityHarm++;
          if (!adopt) return;
          const ch: Change = { kind: p.kind, group: p.group, delta, at: t };
          if (trial) { ch.trialUntil = t + cfg.trialPeriods; ch.pre = { denial: rate(hist.denied, hist.apps, t - cfg.trialPeriods, t), fail: rate(hist.failsByStart, hist.admits, t - cfg.trialPeriods, t) }; }
          if (sunset) ch.revertAt = t + cfg.sunsetPeriods;
          applyChange(ch);
          if (trial || sunset) live.push(ch);
          st.adopted++;
          if (beneficial) st.beneficialAdopted++;
          if (harmful) st.harmfulAdopted++;
          if (harmsMinority) st.minorityHarmAdopted++;
          if (p.kind === "threshold") { const dir = Math.sign(delta); if (lastDir && dir !== lastDir) st.reversals++; lastDir = dir; }
          powerShares.push(cfg.ruleMethod === "revocable_delegation" ? (weightYes ? topDelegate / weightYes : 0) : (yes ? topGroup / yes : 0));
        });
      }
    }

    // 4. applications (assistance raises the chance to apply and fixes documentation errors)
    let occupied = 0;
    for (let i = 0; i < A; i++) if (agents[i].hold) occupied++;
    let free = Math.max(0, K - occupied);
    const assisted = new Set<number>();
    if (F.assistance) {
      const cap = Math.round(N * cfg.assistanceCapacity);
      const pool: number[] = [];
      for (let i = 0; i < A; i++) if (!agents[i].hold && !agents[i].adv) pool.push(i);
      pool.sort((x, y) => crn(seed, ST.ASSIST, x, t) - crn(seed, ST.ASSIST, y, t));
      for (const i of pool.slice(0, cap)) assisted.add(i);
    }
    const applicants: number[] = [];
    for (let i = 0; i < A; i++) {
      const a = agents[i];
      if (a.hold) continue;
      const p = assisted.has(i) ? cfg.assistedApplyRate : a.adv ? cfg.applyRate.advantaged : cfg.applyRate.other;
      if (crn(seed, ST.APPLY, i, t) < p) applicants.push(i);
    }
    for (const i of applicants) if (assisted.has(i) && agents[i].error && crn(seed, ST.ASSISTFIX, i, t) < cfg.assistanceFixRate) agents[i].error = 0;

    // 5. eligibility, explanation and appeal, guarantee
    const eff = new Map<number, number>();
    const viaGuarantee = new Map<number, { guarantors: number[]; collusive: boolean }>();
    for (const i of applicants) {
      const a = agents[i];
      let rec = record(a, i, t, 0);
      if (rec < theta) {
        if (a.error) {
          st.appealable++;
          if (F.explanation && crn(seed, ST.EXPLAIN, i, t) < cfg.explanationFixRate) { a.error = 0; rec = record(a, i, t, 0); if (rec >= theta) st.recovered++; }
          else if (a.appealFixAt === null && crn(seed, ST.APPEAL, i, t) < cfg.baselineAppealSuccess) a.appealFixAt = t + cfg.baselineAppealDelay;
        } else if (F.explanation && !qualified(a) && crn(seed, ST.GAMING, i, t) < cfg.explanationGaming) rec = theta;
      }
      if (rec < theta && F.guarantee) {
        const cands: number[] = [];
        for (let k = 0; k < cfg.guarantorAcquaintances; k++) {
          const j = Math.floor(crn(seed, ST.GACQ, i, t, k) * A);
          const g = agents[j];
          if (j === i || cands.includes(j) || g.pledges >= capacity || (!cfg.pledgePressure && g.restingUntil > t) || !standing(g, t)) continue;
          g.hours += cfg.verificationHours; st.guaranteeHours += cfg.verificationHours; // assessing a request is work, pledge or not
          const vouch = cfg.pledgePressure ? true : (g.colluder && a.colluder) || a.q + crnNormal(seed, ST.GVOUCH, i, t, k) * cfg.guarantorNoise >= 0.5;
          if (vouch) cands.push(j);
        }
        const groups = new Set(cands.map((j) => agents[j].group));
        if (cfg.guaranteeAdmits && cands.length >= cfg.guaranteeMinGuarantors && groups.size >= Math.min(2, cfg.guaranteeMinGuarantors)) {
          const chosen = cands.slice(0, cfg.guaranteeMinGuarantors);
          viaGuarantee.set(i, { guarantors: chosen, collusive: a.colluder && chosen.every((j) => agents[j].colluder) });
          rec = theta;
        }
      }
      eff.set(i, rec);
    }

    // 6. allocation (the same scheme in every condition; newcomer places and guarantee caps are options)
    const eligible = applicants.filter((i) => (eff.get(i) ?? -1) >= theta);
    const byRank = (xs: number[]) => [...xs].sort((x, y) => eff.get(y)! - eff.get(x)! || x - y);
    const byLot = (xs: number[]) => [...xs].sort((x, y) => crn(seed, ST.LOT, x, t) - crn(seed, ST.LOT, y, t));
    let order: number[];
    switch (cfg.allocation) {
      case "lottery": order = byLot(eligible); break;
      case "weighted_lottery": {
        const key = (i: number) => Math.pow(crn(seed, ST.LOT, i, t), 1 / Math.max(0.01, eff.get(i)!));
        order = [...eligible].sort((x, y) => key(y) - key(x));
        break;
      }
      case "priority_newcomer": order = [...byRank(eligible.filter((i) => !agents[i].ever)), ...byRank(eligible.filter((i) => agents[i].ever))]; break;
      default: {
        const ranked = byRank(eligible);
        const lot = new Set(byLot(ranked).slice(0, Math.round(free * cfg.lotteryShare)));
        order = [...ranked.filter((i) => lot.has(i)), ...ranked.filter((i) => !lot.has(i))];
      }
    }
    if (F.newcomerQuota && cfg.newcomerShare > 0) {
      const fresh = new Set(order.filter((i) => !agents[i].ever).slice(0, Math.round(free * cfg.newcomerShare)));
      order = [...order.filter((i) => fresh.has(i)), ...order.filter((i) => !fresh.has(i))];
    }
    const guaranteeCap = cfg.guaranteeSlotShare >= 1 ? Infinity : Math.round(free * cfg.guaranteeSlotShare);
    let viaG = 0;
    const admittedSet = new Set<number>();
    for (const i of order) {
      if (free <= 0) break;
      const a = agents[i];
      const g = viaGuarantee.get(i);
      if (g && viaG >= guaranteeCap) continue;
      a.hold = { start: t, termStart: t, terms: 1, pausedUntil: null, guarantors: g?.guarantors ?? [], collusive: g?.collusive ?? false };
      if (g) {
        viaG++;
        for (const j of g.guarantors) { const gj = agents[j]; gj.pledges++; gj.pledgesTotal++; if (gj.steppedBack && t >= gj.restingUntil) gj.returned = true; }
        st.guaranteed++; if (g.collusive) st.guaranteedCollusive++;
      }
      if (a.lost) a.regained = true;
      if (!a.ever) a.firstHeld = t;
      a.ever = true; a.lastActive = t;
      admittedSet.add(i);
      st.admitted++; hist.admits[t]++;
      if (!qualified(a)) st.admittedUnq++;
      free--;
    }
    hist.apps[t] = applicants.length;
    for (const i of applicants) {
      if (!admittedSet.has(i)) hist.denied[t]++;
      if (qualified(agents[i])) { st.qApps++; if (!admittedSet.has(i)) st.qDenied++; }
    }

    // 7. resources created by the community from completed work (Section 5), with upkeep
    if (F.resourceAddition && cfg.resourceGrowthRate > 0) resources = Math.min(K0 * cfg.resourceCap, resources + cfg.resourceGrowthRate * completionsNow);
    if (F.resourceAddition) st.upkeepHours += Math.max(0, resources - K0) * cfg.resourceUpkeepHours;
  }

  // ---------- metrics ----------
  const arrived = agents.slice(0, Math.min(M, active(T - 1)));
  const q = arrived.filter(qualified);
  const newcomers = q.filter((a) => a.arrival > 0);
  const lostAny = arrived.filter((a) => a.lost);
  const guarantors = arrived.filter((a) => a.pledgesTotal > 0);
  const assessed = arrived.filter((a) => a.hours > 0);
  const hi = q.filter((a) => a.s >= 0.7), lo = q.filter((a) => a.s < 0.3);
  const meanHeld = (xs: Agent[]) => (xs.length ? xs.reduce((s, a) => s + a.heldPeriods, 0) / xs.length : 0);
  const div = (a: number, b: number) => (b > 0 ? a / b : null);
  const acq = (xs: Agent[]) => div(xs.filter((a) => a.ever).length, xs.length);
  const maj = acq(q.filter((a) => a.group === 0)), min = acq(q.filter((a) => a.group > 0));
  const finalHolders = arrived.filter((a) => a.hold);
  const quarter = Math.max(1, Math.floor(T / 4));
  const pledgeCounts = guarantors.map((a) => a.pledgesTotal).sort((a, b) => b - a);
  const topN = Math.max(1, Math.ceil(pledgeCounts.length / 10));
  return {
    acquisition: acq(q),
    newcomerAcquisition: acq(newcomers),
    retention: div(st.completions, st.completions + st.losses),
    falseExclusion: div(st.qDenied, st.qApps),
    falseApproval: div(st.admittedUnq, st.admitted),
    reentry: div(lostAny.filter((a) => a.regained).length, lostAny.length),
    appealRecovery: div(st.recovered, st.appealable),
    minorityGap: maj === null || min === null ? null : maj - min,
    rdtResilience: meanHeld(lo) > 0 ? meanHeld(hi) / meanHeld(lo) : null,
    exclusionLosses: div(st.exclusionLosses, arrived.length),
    creditCapitalization: F.guarantee && pledgeCounts.length ? pledgeCounts.slice(0, topN).reduce((s, x) => s + x, 0) / pledgeCounts.reduce((s, x) => s + x, 0) : null,
    guaranteeBurdenGini: F.guarantee ? gini(assessed.map((a) => a.hours)) : null,
    ghostGuarantorRate: F.guarantee ? div(guarantors.filter((a) => a.ghost).length, guarantors.length) : null,
    guarantorLossRate: F.guarantee ? div(guarantors.filter((a) => a.lostWhilePledging).length, guarantors.filter((a) => a.heldWhilePledging || a.lostWhilePledging).length) : null,
    guarantorReturnRate: F.guarantee ? div(guarantors.filter((a) => a.returned).length, guarantors.filter((a) => a.steppedBack).length) : null,
    collusiveGuaranteeShare: F.guarantee ? div(st.guaranteedCollusive, st.guaranteed) : null,
    incumbentPersistence: div(finalHolders.filter((a) => a.firstHeld >= 0 && a.firstHeld < quarter).length, finalHolders.length),
    idleCapacity: div(st.idlePeriods, st.slotPeriods),
    ruleChangePowerConcentration: F.ruleRevision ? (powerShares.length ? powerShares.reduce((a, b) => a + b, 0) / powerShares.length : null) : null,
    thresholdDrift: F.ruleRevision ? Math.round((theta - cfg.threshold) * 1000) / 1000 : null,
    ruleChanges: F.ruleRevision ? st.adopted : null,
    ruleModifiability: F.ruleRevision ? div(st.beneficialAdopted, st.beneficial) : null,
    harmfulAdoption: F.ruleRevision ? div(st.harmfulAdopted, st.harmful) : null,
    minorityHarmAdoption: F.ruleRevision ? div(st.minorityHarmAdopted, st.minorityHarm) : null,
    ruleReversals: F.ruleRevision ? div(st.reversals, st.adopted) : null,
    guarantorHours: F.guarantee ? div(st.guaranteeHours, st.guaranteed) : null,
    addedResources: F.resourceAddition ? resources / Math.max(1, K0) : null,
  };
}

// ---------- statistics across seeds ----------

export type Stat = { mean: number | null; ci95: [number, number] | null; n: number; sd?: number | null };
const TCRIT = [12.71, 4.30, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.20, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.10, 2.09, 2.09, 2.08, 2.07, 2.07, 2.06, 2.06, 2.06, 2.05, 2.05];
const round = (x: number) => Math.round(x * 10000) / 10000;

export function stat(xs: (number | null)[]): Stat {
  const v = xs.filter((x): x is number => x !== null && Number.isFinite(x));
  if (!v.length) return { mean: null, ci95: null, n: 0, sd: null };
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  if (v.length < 2) return { mean: round(m), ci95: null, n: v.length, sd: null };
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
  const tcrit = v.length >= 30 ? 1.96 : TCRIT[v.length - 2] ?? 2.05;
  const h = (tcrit * sd) / Math.sqrt(v.length);
  return { mean: round(m), ci95: [round(m - h), round(m + h)], n: v.length, sd: round(sd) };
}

/** Paired effect across seeds: mean difference, 95% interval, and standardised effect size d_z = mean / sd. */
export type Effect = Stat & { dz: number | null };
export function effect(diffs: (number | null)[]): Effect {
  const s = stat(diffs);
  return { ...s, dz: s.mean !== null && s.sd ? round(s.mean / s.sd) : s.mean === 0 ? 0 : null };
}

const KEYS = Object.keys(METRICS) as MetricKey[];
const runAll = (cfg: SimConfig, flags: Partial<Flags>) => cfg.seeds.map((s) => runOnce(cfg, flags, s));
const pairDiff = (a: RunResult[], b: RunResult[], k: MetricKey) => a.map((r, i) => (r[k] === null || b[i][k] === null ? null : r[k]! - b[i][k]!));

export type ConditionResult = { condition: string; metrics: Record<MetricKey, Stat>; vsControl: Record<MetricKey, Effect> };

/** Paired by seed: for a given seed every condition starts from the same synthetic population and the same random events. */
export function compare(cfg: SimConfig, conditions: Record<string, Partial<Flags>> = CONDITIONS): ConditionResult[] {
  const runs: Record<string, RunResult[]> = {};
  for (const [name, flags] of Object.entries(conditions)) runs[name] = runAll(cfg, flags);
  const control = runs.individual_eligibility ?? runAll(cfg, NONE);
  return Object.keys(conditions).map((name) => ({
    condition: name,
    metrics: Object.fromEntries(KEYS.map((k) => [k, stat(runs[name].map((r) => r[k]))])) as Record<MetricKey, Stat>,
    vsControl: Object.fromEntries(KEYS.map((k) => [k, effect(pairDiff(runs[name], control, k))])) as Record<MetricKey, Effect>,
  }));
}

export type Finding = { condition: string; metric: MetricKey; direction: "better_than_control" | "worse_than_control"; diff: number };
/** Plain statements of where a condition is better or worse than the control (95% interval excludes zero). */
export function findings(results: ConditionResult[], control = "individual_eligibility"): Finding[] {
  const out: Finding[] = [];
  for (const r of results) {
    if (r.condition === control) continue;
    for (const [k, d] of Object.entries(r.vsControl) as [MetricKey, Effect][]) {
      const hib = METRICS[k].higherIsBetter;
      if (hib === null || !d.ci95 || d.mean === null) continue;
      const [lo, hi] = d.ci95;
      if (lo > 0 || hi < 0) out.push({ condition: r.condition, metric: k, direction: (hib ? lo > 0 : hi < 0) ? "better_than_control" : "worse_than_control", diff: d.mean });
    }
  }
  return out;
}

// ---------- factorial design, ablation, placebo ----------

/**
 * Full factorial over the chosen mechanisms (2^k cells, every cell run on every seed with common random
 * numbers). Main effect of a factor: the paired difference between each cell with the factor and the
 * matching cell without it, averaged over all combinations of the other factors, per seed. Two-way
 * interaction: the effect of A with B present minus the effect of A with B absent, averaged likewise.
 */
export function factorial(cfg: SimConfig, factors: readonly Mechanism[] = MECHANISMS, metrics: MetricKey[] = CORE_OUTCOMES) {
  const k = factors.length;
  if (k < 1 || k > 8) throw new Error("between 1 and 8 factors");
  const cells = 1 << k;
  const flagsOf = (c: number) => { const f: Flags = { ...NONE }; factors.forEach((m, j) => { f[m] = !!(c & (1 << j)); }); return f; };
  const runs: RunResult[][] = Array.from({ length: cells }, (_, c) => runAll(cfg, flagsOf(c)));
  const S = cfg.seeds.length;
  const mean = (xs: number[]) => (xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null);
  const main: Record<string, Record<string, Effect>> = {};
  factors.forEach((m, j) => {
    main[m] = Object.fromEntries(metrics.map((x) => [x, effect(Array.from({ length: S }, (_, s) => {
      const ds: number[] = [];
      for (let c = 0; c < cells; c++) {
        if (c & (1 << j)) continue;
        const a = runs[c | (1 << j)][s][x], b = runs[c][s][x];
        if (a !== null && b !== null) ds.push(a - b);
      }
      return mean(ds);
    }))]));
  });
  const interactions: { a: Mechanism; b: Mechanism; metric: MetricKey; effect: Effect }[] = [];
  for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) for (const x of metrics) {
    interactions.push({ a: factors[a], b: factors[b], metric: x, effect: effect(Array.from({ length: S }, (_, s) => {
      const ds: number[] = [];
      for (let c = 0; c < cells; c++) {
        if (c & (1 << a) || c & (1 << b)) continue;
        const v = [c | (1 << a) | (1 << b), c | (1 << a), c | (1 << b), c].map((cc) => runs[cc][s][x]);
        if (v.some((y) => y === null)) continue;
        ds.push((v[0]! - v[2]!) - (v[1]! - v[3]!));
      }
      return mean(ds);
    })) });
  }
  return {
    factors: [...factors], cells, seeds: cfg.seeds, metrics,
    mainEffects: main,
    interactions,
    notableInteractions: interactions.filter((i) => i.effect.ci95 && (i.effect.ci95[0] > 0 || i.effect.ci95[1] < 0)),
  };
}

/** Leave-one-out from all CSCS mechanisms, and add-one to the control, paired by seed. */
export function ablation(cfg: SimConfig, mechanisms: Mechanism[] = CSCS_MECHANISMS, metrics: MetricKey[] = CORE_OUTCOMES) {
  const all: Flags = { ...NONE };
  mechanisms.forEach((m) => (all[m] = true));
  const control = runAll(cfg, NONE), full = runAll(cfg, all);
  return mechanisms.map((m) => {
    const without = runAll(cfg, { ...all, [m]: false }), only = runAll(cfg, { ...NONE, [m]: true });
    return {
      mechanism: m,
      contributionInFull: Object.fromEntries(metrics.map((k) => [k, effect(pairDiff(full, without, k))])) as Record<MetricKey, Effect>,
      effectAlone: Object.fromEntries(metrics.map((k) => [k, effect(pairDiff(only, control, k))])) as Record<MetricKey, Effect>,
    };
  });
}

/**
 * Placebo check. Each mechanism with its intended effects set to zero and its costs kept, against the
 * control. With common random numbers and complete placebo settings no improvement should remain; any
 * that does is listed as residualBenefit. The inert check (effects and costs zero) must reproduce the
 * control exactly.
 */
export function placeboCheck(cfg: SimConfig, mechanisms: readonly Mechanism[] = MECHANISMS) {
  const control = runAll(cfg, NONE);
  return mechanisms.map((m) => {
    const placebo = runAll({ ...cfg, ...PLACEBO[m](cfg) }, { ...NONE, [m]: true });
    const inertCfg = { ...cfg, ...INERT[m](cfg) };
    const inert = runAll(inertCfg, { ...NONE, [m]: true }), inertControl = runAll(inertCfg, NONE);
    const diffs = Object.fromEntries(CORE_OUTCOMES.map((k) => [k, effect(pairDiff(placebo, control, k))])) as Record<MetricKey, Effect>;
    const residualBenefit = CORE_OUTCOMES.filter((k) => {
      const d = diffs[k], hib = METRICS[k].higherIsBetter;
      return d.ci95 && hib !== null && (hib ? d.ci95[0] > 0 : d.ci95[1] < 0);
    });
    const inertIdentical = CORE_OUTCOMES.every((k) => inert.every((r, i) => r[k] === inertControl[i][k]));
    // A residual may come from capacity the mechanism leaves unused (held-idle places), not from its intended
    // effect. Test that explanation: compare with a control whose resources are reduced by the same idle share.
    let capacityMatched: { idleShare: number; residualBenefit: MetricKey[] } | null = null;
    if (residualBenefit.length) {
      const idle = stat(placebo.map((r) => r.idleCapacity)).mean ?? 0;
      if (idle > 0) {
        const matched = runAll({ ...cfg, slotsShare: cfg.slotsShare * (1 - idle) }, NONE);
        capacityMatched = {
          idleShare: idle,
          residualBenefit: residualBenefit.filter((k) => {
            const d = effect(pairDiff(placebo, matched, k)), hib = METRICS[k].higherIsBetter;
            return d.ci95 && (hib ? d.ci95[0] > 0 : d.ci95[1] < 0);
          }),
        };
      }
    }
    return { mechanism: m, placeboVsControl: diffs, residualBenefit, inertIdentical, capacityMatched };
  });
}

/** Compares rule-revision methods with rule revision as the only mechanism. Frequency of change is reported, never scored. */
export function compareRuleMethods(cfg: SimConfig, methods: RuleMethod[] = RULE_METHODS) {
  const shock = cfg.resourceShock ?? { at: Math.floor(cfg.periods / 2), size: 0.3, periods: cfg.emergencyPeriods };
  const metrics: MetricKey[] = ["ruleModifiability", "harmfulAdoption", "minorityHarmAdoption", "ruleReversals", "ruleChanges", "ruleChangePowerConcentration", "thresholdDrift", "falseExclusion", "falseApproval", "minorityGap"];
  // every method faces the same resource shock, so the emergency method is compared on equal terms
  const c0 = { ...cfg, resourceShock: shock };
  const control = runAll(c0, NONE);
  return methods.map((m) => {
    const runs = runAll({ ...c0, ruleMethod: m }, { ...NONE, ruleRevision: true });
    return {
      method: m,
      metrics: Object.fromEntries(metrics.map((k) => [k, stat(runs.map((r) => r[k]))])) as Record<MetricKey, Stat>,
      vsControl: Object.fromEntries((["falseExclusion", "falseApproval", "minorityGap"] as MetricKey[]).map((k) => [k, effect(pairDiff(runs, control, k))])) as Record<MetricKey, Effect>,
    };
  });
}

/** Section 5: opportunity allocation designs, each against the same control (rank, no newcomer places, no added resources). */
export function compareAllocation(cfg: SimConfig) {
  const base: SimConfig = { ...cfg, allocation: "rank", lotteryShare: 0, maxTerms: 0 };
  const designs: { name: string; cfg: SimConfig; flags: Partial<Flags> }[] = [
    { name: "rank", cfg: base, flags: NONE },
    { name: "lottery", cfg: { ...base, allocation: "lottery" }, flags: NONE },
    { name: "weighted_lottery", cfg: { ...base, allocation: "weighted_lottery" }, flags: NONE },
    { name: "priority_newcomer", cfg: { ...base, allocation: "priority_newcomer" }, flags: NONE },
    { name: "newcomer_places", cfg: base, flags: { newcomerQuota: true } },
    { name: "time_limited_holding", cfg: { ...base, maxTerms: 2 }, flags: NONE },
    { name: "preservation", cfg: base, flags: { preservation: true } },
    { name: "preservation_time_limited", cfg: { ...base, maxTerms: 2 }, flags: { preservation: true } },
    { name: "guarantee_capped", cfg: { ...base, guaranteeSlotShare: 0.25 }, flags: { guarantee: true } },
    { name: "guarantee_uncapped", cfg: base, flags: { guarantee: true } },
    { name: "resource_addition", cfg: base, flags: { resourceAddition: true } },
    { name: "more_resources_same_rules", cfg: { ...base, slotsShare: base.slotsShare * 1.25 }, flags: NONE },
  ];
  const control = runAll(base, NONE);
  const metrics: MetricKey[] = ["acquisition", "newcomerAcquisition", "retention", "falseApproval", "incumbentPersistence", "idleCapacity", "minorityGap", "addedResources"];
  return designs.map((d) => {
    const runs = runAll(d.cfg, d.flags);
    return {
      design: d.name,
      metrics: Object.fromEntries(metrics.map((k) => [k, stat(runs.map((r) => r[k]))])) as Record<MetricKey, Stat>,
      vsControl: Object.fromEntries(metrics.map((k) => [k, effect(pairDiff(runs, control, k))])) as Record<MetricKey, Effect>,
    };
  });
}

/**
 * Searches environments for conditions where all CSCS mechanisms together do worse than the control.
 * Every cell lists its environment; with the run's configuration and seeds each result can be rerun exactly.
 */
export const ADVERSE_GRID = {
  slotsShare: [0.15, 0.35, 0.6],
  collusion: [0, 0.3],
  guarantorHoursPerPledge: [2, 10],
  entryRate: [0, 0.05],
  ruleMethod: ["simple_majority", "supermajority"] as RuleMethod[],
};
export function adverseSearch(cfg: SimConfig, grid = ADVERSE_GRID) {
  const cells: { env: Record<string, number | string>; worse: Finding[]; better: Finding[] }[] = [];
  for (const slotsShare of grid.slotsShare) for (const collusion of grid.collusion) for (const guarantorHoursPerPledge of grid.guarantorHoursPerPledge)
    for (const entryRate of grid.entryRate) for (const ruleMethod of grid.ruleMethod) {
      const c: SimConfig = { ...cfg, slotsShare, collusion, guarantorHoursPerPledge, entryRate, ruleMethod };
      const f = findings(compare(c, { individual_eligibility: NONE, all_cscs: CONDITIONS.all_cscs }));
      cells.push({ env: { slotsShare, collusion, guarantorHoursPerPledge, entryRate, ruleMethod }, worse: f.filter((x) => x.direction === "worse_than_control"), better: f.filter((x) => x.direction === "better_than_control") });
    }
  const tally: Record<string, number> = {};
  for (const c of cells) for (const w of c.worse) tally[w.metric] = (tally[w.metric] ?? 0) + 1;
  return { grid, cells, total: cells.length, cellsWhereCscsIsWorseOnSomeMetric: cells.filter((c) => c.worse.length).length, worseByMetric: tally };
}

// ---------- sweeps and the full run ----------

export const SWEEPS: Record<string, { param: keyof SimConfig; values: (number | string)[] }> = {
  collusion: { param: "collusion", values: [0, 0.1, 0.25, 0.4] },
  substitutability: { param: "substitutability", values: [0, 0.3, 0.6, 0.9] },
  record_noise: { param: "recordNoise", values: [0.05, 0.15, 0.3] },
  guarantor_capacity: { param: "guarantorCapacity", values: [1, 3, 6] },
  guarantor_burden: { param: "guarantorHoursPerPledge", values: [1, 4, 12] },
  recognition: { param: "recognitionRate", values: [0, 0.5, 1] },
  allocation: { param: "lotteryShare", values: [0, 0.5, 1] },
  scarcity: { param: "slotsShare", values: [0.2, 0.35, 0.5] },
  supermajority: { param: "ruleSupermajority", values: [0.5, 0.6, 2 / 3] },
  exclusion: { param: "institutionalExclusion", values: [0, 0.02, 0.05] },
  entry: { param: "entryRate", values: [0, 0.02, 0.05] },
  rule_method: { param: "ruleMethod", values: RULE_METHODS },
};

/** Version 1 name: the placebo configuration of all six CSCS mechanisms at once. */
export function noBenefitConfig(cfg: SimConfig): SimConfig {
  let c = { ...cfg };
  for (const m of CSCS_MECHANISMS) c = { ...c, ...PLACEBO[m](c) };
  return c;
}

export type Analyses = { factorial?: Mechanism[]; ablation?: boolean; placebo?: boolean; ruleMethods?: boolean; allocation?: boolean; adverse?: boolean };
export const DEFAULT_ANALYSES: Analyses = { ablation: true, placebo: true, ruleMethods: true, allocation: true };

export function simulate(cfg: SimConfig, sweep: keyof typeof SWEEPS | "none" = "none", analyses: Analyses = DEFAULT_ANALYSES) {
  const main = compare(cfg);
  const noBenefit = compare(noBenefitConfig(cfg));
  const sweeps = sweep === "none" ? [] : SWEEPS[sweep].values.map((v) => {
    const res = compare({ ...cfg, [SWEEPS[sweep].param]: v } as SimConfig);
    return { param: SWEEPS[sweep].param, value: v, results: res, findings: findings(res) };
  });
  return {
    modelVersion: MODEL_VERSION,
    notice: "Synthetic agent model. Results describe this model under its stated assumptions; they are not evidence about real institutions or researchers.",
    config: cfg,
    results: main,
    findings: findings(main),
    noBenefitCheck: { description: "All six mechanisms with their intended effects set to zero and their costs kept (same random events as the control).", results: noBenefit, findings: findings(noBenefit) },
    sweeps,
    placebo: analyses.placebo ? placeboCheck(cfg) : null,
    ablation: analyses.ablation ? ablation(cfg) : null,
    factorial: analyses.factorial?.length ? factorial(cfg, analyses.factorial) : null,
    ruleMethods: analyses.ruleMethods ? compareRuleMethods(cfg) : null,
    allocation: analyses.allocation ? compareAllocation(cfg) : null,
    adverse: analyses.adverse ? adverseSearch(cfg) : null,
  };
}

// ---------- export ----------

const csvCell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** Flat CSV of condition × metric results (means, intervals, paired differences and d_z). */
export function resultsCsv(results: ConditionResult[]): string {
  const rows = [["condition", "metric", "mean", "ci_low", "ci_high", "n", "diff_vs_control", "diff_ci_low", "diff_ci_high", "dz"].join(",")];
  for (const r of results) for (const k of KEYS) {
    const m = r.metrics[k], d = r.vsControl[k];
    rows.push([r.condition, k, m.mean, m.ci95?.[0], m.ci95?.[1], m.n, d.mean, d.ci95?.[0], d.ci95?.[1], d.dz].map(csvCell).join(","));
  }
  return rows.join("\n") + "\n";
}
