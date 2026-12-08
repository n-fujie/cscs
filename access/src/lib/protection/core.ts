/**
 * Book IV — Pre-Offence Operational Shapes (Fujie, 7 December 2026). Pure logic, no database.
 *
 * What this module is: a way to record a specified harmful *operation* (a payment outside its contract,
 * a withheld delivery, an unreviewable restriction), the evidence for each step on its own address
 * (MSOI interval, time window, bridge kind, status, Five-S, clocks, losses), and a scoped, reviewable,
 * expiring restriction of one permission — with basic support, challenge and political participation
 * never restrictable.
 *
 * What it will never do (Book IV §3, §9.3, §13): predict offending, score or rank a person, keep a
 * blacklist, monitor a person, infer intent from a mismatch, or impose a sanction automatically. There is
 * no field for a person's name; a restriction attaches to a pseudonymous channel and one operation scope.
 */

// ---------------------------------------------------------------------------
// §5 MSOI reference intervals, §4.2 windows, §5.1 bridges, §5.2 status and losses
// ---------------------------------------------------------------------------

export const MS_LEVELS = ["MS0", "MS1", "MS2", "MS3", "MS4", "MS5", "MS6", "MS7", "MS8", "MS9", "MS10"] as const;
export type MsLevel = (typeof MS_LEVELS)[number];
export const WINDOWS = ["T0", "T1", "T2", "T3", "T4", "T5", "T6"] as const;
export type Window = (typeof WINDOWS)[number];
/** §5.1: a cross-scale bridge is itself an evidential claim; each kind has a different warrant. */
export const BRIDGES = ["constitution", "transmission", "causal", "observation", "qualification", "execution"] as const;
export type Bridge = (typeof BRIDGES)[number];
/** §5.2: five statuses. A missing observation is not a negative finding. */
export const EVIDENCE_STATUS = ["supported", "contradicted", "unresolved", "not_observed", "not_applicable"] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUS)[number];
export const LOSSES = ["acquisition", "representational", "temporal", "resolution", "relational", "access_restriction", "replay_deficit"] as const;
export type Loss = (typeof LOSSES)[number];
export const FIVE_S = ["scale", "size", "speed", "structure", "sensitivity"] as const;

export type EvidenceInput = {
  ms: MsLevel; window: Window; bridge: Bridge; status: EvidenceStatus; source?: string | null;
  occurredAt?: string | null; acquiredAt?: string | null; verifiedAt?: string | null; losses?: Loss[];
};

/**
 * §4.2, §5.1–§5.2. Problems with an evidence record. A supported or contradicted bridge names its source;
 * clocks are kept apart and a later acquisition time cannot precede the occurrence it records; a status of
 * "not observed" is not a finding and carries no verification time.
 */
export function evidenceProblems(e: EvidenceInput): string[] {
  const p: string[] = [];
  if ((e.status === "supported" || e.status === "contradicted") && !e.source?.trim()) p.push("source_required");
  const t = (s?: string | null) => (s ? Date.parse(s) : NaN);
  if (!isNaN(t(e.occurredAt)) && !isNaN(t(e.acquiredAt)) && t(e.acquiredAt) < t(e.occurredAt)) p.push("acquired_before_occurred");
  if (!isNaN(t(e.acquiredAt)) && !isNaN(t(e.verifiedAt)) && t(e.verifiedAt) < t(e.acquiredAt)) p.push("verified_before_acquired");
  if ((e.status === "not_observed" || e.status === "not_applicable") && e.verifiedAt) p.push("unobserved_not_verified");
  return p;
}

// ---------------------------------------------------------------------------
// §6 Nine functional candidates (not a census of crimes; their benign uses are kept)
// ---------------------------------------------------------------------------

export const CANDIDATES = ["A", "U", "I", "D", "C", "V", "L", "R", "F"] as const;
export type Candidate = (typeof CANDIDATES)[number];
/** The first six concern a possible immediate transition; L, R, F concern loss and recurrence (§6). */
export const IMMEDIATE: readonly Candidate[] = ["A", "U", "I", "D", "C", "V"];
export const CANDIDATE_STATE = ["present", "absent", "unresolved"] as const;

// ---------------------------------------------------------------------------
// §8 Study A: an exhaustive Boolean fixture over 2^9 = 512 assignments
// ---------------------------------------------------------------------------

/**
 * The stipulated fixture. It reproduces every number in §8.2 and §8.3 (checked in the unit tests):
 *   invalid commitment = A ∧ U ∧ I ∧ (V ∨ D)        48 states, 2 inclusion-minimal sets
 *   invalid exclusion  = A ∧ U ∧ C ∧ V               32 states, 1 set
 *   either immediate   = commitment ∨ exclusion      64 states, 3 sets (16 overlap)
 *   residual loss      = either ∧ L ∧ R              16 states, 3 sets
 *   repeated loss      = residual ∧ F                 8 states, 3 sets
 * The book's model.py is not in hand; this is a reconstruction that matches all published counts. It is a
 * logical stress test, not a model of real harm, and setting A to zero is not a proposed policy (§8.1).
 */
export const ENDPOINTS = ["commitment", "exclusion", "either", "residual", "repeated"] as const;
export type Endpoint = (typeof ENDPOINTS)[number];
type State = Record<Candidate, boolean>;

export function fixture(s: State): Record<Endpoint, boolean> {
  const commitment = s.A && s.U && s.I && (s.V || s.D);
  const exclusion = s.A && s.U && s.C && s.V;
  const either = commitment || exclusion;
  const residual = either && s.L && s.R;
  return { commitment, exclusion, either, residual, repeated: residual && s.F };
}

function stateOf(mask: number): State {
  const s = {} as State;
  CANDIDATES.forEach((c, i) => { s[c] = !!(mask & (1 << i)); });
  return s;
}
const ALL_STATES = Array.from({ length: 512 }, (_, m) => stateOf(m));

/** Book §8.2 and §8.3 values, for display beside the reproduction. */
export const STUDY_A_EXPECTED = {
  positives: { commitment: 48, exclusion: 32, either: 64, residual: 16, repeated: 8 },
  minimalSets: { commitment: 2, exclusion: 1, either: 3, residual: 3, repeated: 3 },
  subtraction: {
    A: [64, 16, 8], U: [64, 16, 8], I: [32, 8, 4], D: [16, 4, 2], C: [16, 4, 2], V: [32, 8, 4], L: [0, 16, 8], R: [0, 16, 8], F: [0, 0, 8],
  } as Record<Candidate, [number, number, number]>,
  invariantPairs: { commitment: 10, exclusion: 16, either: 4, residual: 6, repeated: 10, joint: 2 },
  overlap: 16, fullPanelClasses: 7, activeClassesEither: 5,
};

/** Inclusion-minimal sufficient sets. The fixture is monotone, so S suffices iff the state with exactly S true is positive. */
function minimalSets(ep: Endpoint): Candidate[][] {
  const suff = (m: number) => fixture(stateOf(m))[ep];
  const out: number[] = [];
  for (let m = 0; m < 512; m++) {
    if (!suff(m)) continue;
    let minimal = true;
    for (let b = 0; b < 9 && minimal; b++) if (m & (1 << b) && suff(m & ~(1 << b))) minimal = false;
    if (minimal) out.push(m);
  }
  return out.map((m) => CANDIDATES.filter((_, i) => m & (1 << i)));
}

/** Count of states where the endpoint is present and setting c to zero removes it. */
function subtraction(c: Candidate, ep: Endpoint) {
  return ALL_STATES.filter((s) => fixture(s)[ep] && !fixture({ ...s, [c]: false })[ep]).length;
}

/** §6.1 E_j(i,k): number of states where exchanging the values of i and k changes the endpoint. */
function mismatch(i: Candidate, k: Candidate, ep: Endpoint) {
  return ALL_STATES.filter((s) => fixture(s)[ep] !== fixture({ ...s, [i]: s[k], [k]: s[i] })[ep]).length;
}

function classes(members: readonly Candidate[], joined: (a: Candidate, b: Candidate) => boolean): Candidate[][] {
  const parent = new Map(members.map((m) => [m, m] as [Candidate, Candidate]));
  const find = (x: Candidate): Candidate => (parent.get(x) === x ? x : find(parent.get(x)!));
  for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++)
    if (joined(members[i], members[j])) parent.set(find(members[i]), find(members[j]));
  const groups = new Map<Candidate, Candidate[]>();
  for (const m of members) groups.set(find(m), [...(groups.get(find(m)) ?? []), m]);
  return [...groups.values()];
}

export function studyA() {
  const positives = Object.fromEntries(ENDPOINTS.map((e) => [e, ALL_STATES.filter((s) => fixture(s)[e]).length])) as Record<Endpoint, number>;
  const sets = Object.fromEntries(ENDPOINTS.map((e) => [e, minimalSets(e)])) as Record<Endpoint, Candidate[][]>;
  const sub = Object.fromEntries(CANDIDATES.map((c) => [c, [subtraction(c, "either"), subtraction(c, "residual"), subtraction(c, "repeated")]])) as Record<Candidate, [number, number, number]>;
  const pairs: { i: Candidate; k: Candidate; e: Record<Endpoint, number> }[] = [];
  for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) {
    const i = CANDIDATES[a], k = CANDIDATES[b];
    pairs.push({ i, k, e: Object.fromEntries(ENDPOINTS.map((ep) => [ep, mismatch(i, k, ep)])) as Record<Endpoint, number> });
  }
  const invariant = Object.fromEntries(ENDPOINTS.map((ep) => [ep, pairs.filter((p) => p.e[ep] === 0).length])) as Record<Endpoint, number>;
  const jointPairs = pairs.filter((p) => ENDPOINTS.every((ep) => p.e[ep] === 0)).map((p) => [p.i, p.k] as [Candidate, Candidate]);
  const zero = (a: Candidate, b: Candidate, eps: readonly Endpoint[]) => {
    const p = pairs.find((x) => (x.i === a && x.k === b) || (x.i === b && x.k === a))!;
    return eps.every((ep) => p.e[ep] === 0);
  };
  const fullPanel = classes(CANDIDATES, (a, b) => zero(a, b, ENDPOINTS));
  const active = CANDIDATES.filter((c) => sub[c][0] > 0);
  const activeEither = classes(active, (a, b) => zero(a, b, ["either"]));
  const overlap = ALL_STATES.filter((s) => fixture(s).commitment && fixture(s).exclusion).length;
  return {
    states: 512, positives, minimalSets: sets, subtraction: sub, exchange: pairs, invariantPairs: { ...invariant, joint: jointPairs.length },
    jointPairs, fullPanelClasses: fullPanel, activeEither, overlap,
  };
}

// ---------------------------------------------------------------------------
// §6.2 Separation witnesses: four conditions, sixteen assignments
// ---------------------------------------------------------------------------

/** contact = A, authorised delivery = A × P, affected cost = 4L, restored function = R (constructed countermodels). */
export function separationWitnesses() {
  const rows = Array.from({ length: 16 }, (_, m) => {
    const A = !!(m & 8), P = !!(m & 4), L = !!(m & 2), R = !!(m & 1);
    return { A, P, L, R, contact: A, delivery: A && P, cost: L ? 4 : 0, restored: R };
  });
  const find = (A: boolean, P: boolean, L: boolean, R: boolean) => rows.find((r) => r.A === A && r.P === P && r.L === L && r.R === R)!;
  return {
    rows,
    // Contact vs permission: neither delivers; only the first keeps contact.
    contactVsPermission: [find(true, false, false, false), find(false, true, false, false)],
    // Incidence vs restoration: restoring a function does not certify a fair allocation of its cost.
    incidenceVsRestoration: [find(false, false, true, true), find(false, false, false, false)],
  };
}

// ---------------------------------------------------------------------------
// §7.1 Responsibility profile (nine relations; never summed)
// ---------------------------------------------------------------------------

export const PROFILE = ["G", "P", "C", "W", "K", "N", "L", "B", "R"] as const;
export type ProfileDim = (typeof PROFILE)[number];
export const PROFILE_STATUS = ["supported", "contradicted", "unresolved", "not_applicable"] as const;

// ---------------------------------------------------------------------------
// §7.4, §9.1, §9.4, §10.6–§10.7 Scoped restriction: three (four) clocks
// ---------------------------------------------------------------------------

/** Operations that may be restricted, one at a time (§9.4 table). */
export const RESTRICTABLE = ["reserve_administration", "evidence_administration", "elevated_transaction", "guarantee_issue", "fund_transfer", "contact_with_party"] as const;
export type Scope = (typeof RESTRICTABLE)[number];
/** Never restrictable: these are parallel functions, not privileges (§9, §9.4, §12.3). */
export const NEVER_RESTRICTABLE = ["basic_support", "challenge_decision", "political_participation", "protected_service", "all_operations"] as const;
/** Grounds a restriction may rest on: a specified operation and present evidence. */
export const GROUNDS = ["contract_breach", "immediate_safety", "conflict_of_interest", "legal_restriction"] as const;
/**
 * §3, §9.3, §9.4, §10.7: grounds that are refused and kept as refused attempts. Poverty, a credit record, a
 * prior record, dissent, a complaint against an official, a protected characteristic, biometrics and any
 * prediction of offending are never grounds.
 */
export const PROHIBITED_GROUNDS = ["credit_history", "poverty", "prior_record", "dissent", "complaint_against_officer", "protected_characteristic", "biometric", "predicted_offending", "unresolved_review"] as const;
export const REVIEW_OUTCOMES = ["lift", "retain", "unknown"] as const;
export type ReviewOutcome = (typeof REVIEW_OUTCOMES)[number];
/** Review window. Book IV gives no number; this build reuses Book VII §3's 14-day review of a suspension. */
export const REVIEW_MAX_DAYS = 14;
/** §10.6: after two unknown observations the simulated process had no further capacity; here it must escalate. */
export const UNKNOWN_LIMIT = 2;

export type RestrictionInput = {
  scope: string; ground: string; evidence?: string | null; authority?: string | null; alternativeRoute?: string | null;
  reviewDue: string; decidedOn: string; decidedOffice?: string | null; concernsOffice?: string | null;
};

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * Problems with a proposed restriction. The burden of justification falls on the party imposing it (§9.4):
 * which operation, which evidence, which authority, which alternative route, and when it will be reviewed.
 * An office restricting an operation that concerns itself is a conflict (§9.1: an officer cannot exempt, or
 * judge, their own transaction).
 */
export function restrictionProblems(r: RestrictionInput): string[] {
  const p: string[] = [];
  if ((NEVER_RESTRICTABLE as readonly string[]).includes(r.scope)) p.push("scope_not_restrictable");
  else if (!(RESTRICTABLE as readonly string[]).includes(r.scope)) p.push("scope_unknown");
  if ((PROHIBITED_GROUNDS as readonly string[]).includes(r.ground)) p.push("prohibited_ground");
  else if (!(GROUNDS as readonly string[]).includes(r.ground)) p.push("ground_unknown");
  if (!r.evidence?.trim()) p.push("evidence_required");
  if (!r.authority?.trim()) p.push("authority_required");
  if (!r.alternativeRoute?.trim()) p.push("alternative_route_required");
  const span = days(r.decidedOn, r.reviewDue);
  if (!(span >= 0)) p.push("review_before_decision");
  else if (span > REVIEW_MAX_DAYS) p.push("review_too_late");
  if (r.decidedOffice?.trim() && r.concernsOffice?.trim() && r.decidedOffice.trim().toLowerCase() === r.concernsOffice.trim().toLowerCase()) p.push("decider_conflict");
  return p;
}

export type ReviewInput = { outcome: ReviewOutcome; reviewerOffice?: string | null; sameMemberAsDecider: boolean; nextReviewDue?: string | null; reviewedOn: string; reason?: string | null };
export type RestrictionState = { decidedOffice: string | null; concernsOffice: string | null; liftedAt: string | null; reviews: { outcome: string }[] };

/**
 * §10.6, §12.2: a review must be independent of the challenged office and of the decider, must be able to
 * change the result, and a retention must set its own next review date (no automatic renewal). "Unknown" is
 * neither a finding nor a clearance; after UNKNOWN_LIMIT of them the case needs escalation.
 */
export function reviewProblems(r: RestrictionState, v: ReviewInput): string[] {
  const p: string[] = [];
  if (r.liftedAt) p.push("already_lifted");
  if (v.sameMemberAsDecider) p.push("reviewer_is_decider");
  const office = v.reviewerOffice?.trim().toLowerCase();
  if (office && (office === r.concernsOffice?.trim().toLowerCase() || office === r.decidedOffice?.trim().toLowerCase())) p.push("reviewer_not_independent");
  if (v.outcome === "retain") {
    if (!v.nextReviewDue) p.push("next_review_required");
    else {
      const span = days(v.reviewedOn, v.nextReviewDue);
      if (!(span > 0)) p.push("next_review_not_future");
      else if (span > REVIEW_MAX_DAYS) p.push("review_too_late");
    }
  }
  if (v.outcome !== "unknown" && !v.reason?.trim()) p.push("reason_required");
  return p;
}

export type Clocks = {
  historical: "supported" | "contradicted" | "unresolved" | "none";
  protective: "active" | "lifted";
  protectiveWarrant: "warranted" | "unwarranted" | "unresolved";
  restoration: "original" | "substitute" | "none" | "not_due";
  substituteAdequacy: string | null;
  reviewDue: string | null;
  overdue: boolean;
  unknowns: number;
  escalate: boolean;
  notes: string[];
};

/**
 * §7.4 H(q), P(q,t), D(q,t), S(q,t) as separate registers. Lifting a restriction does not change H; H does
 * not establish P; a substitute is not the original; a passed review date is an institutional failure that
 * neither renews nor dissolves the restriction.
 */
export function clocks(input: {
  liftedAt: string | null; reviewDue: string; today: string;
  reviews: { outcome: string; next_review_due?: string | null; created_at: string }[];
  findings: { status: string; created_at: string }[];
  deliveries: { kind: string; adequacy: string; created_at: string }[];
}): Clocks {
  const by = <T extends { created_at: string }>(xs: T[]) => [...xs].sort((a, b) => Date.parse(String(a.created_at)) - Date.parse(String(b.created_at)));
  const reviews = by(input.reviews), findings = by(input.findings), deliveries = by(input.deliveries);
  const lastDecisive = [...reviews].reverse().find((r) => r.outcome !== "unknown");
  const lastRetain = [...reviews].reverse().find((r) => r.outcome === "retain");
  let unknowns = 0;
  for (const r of [...reviews].reverse()) { if (r.outcome === "unknown") unknowns++; else break; }
  const reviewDue = input.liftedAt ? null : String(lastRetain?.next_review_due ?? input.reviewDue).slice(0, 10);
  const overdue = !!reviewDue && reviewDue < input.today;
  const original = deliveries.find((d) => d.kind === "original");
  const substitute = deliveries.find((d) => d.kind === "substitute");
  const historical = (findings.at(-1)?.status ?? "none") as Clocks["historical"];
  const notes: string[] = [];
  if (input.liftedAt && historical === "supported") notes.push("lift_keeps_history");
  if (input.liftedAt && !original && !substitute) notes.push("cleared_not_delivered");
  if (!original && substitute) notes.push("substitute_not_restoration");
  if (overdue) notes.push("overdue_institutional_failure");
  if (unknowns > 0) notes.push("unknown_not_finding");
  if (!input.liftedAt && historical === "supported") notes.push("history_not_present_warrant");
  return {
    historical,
    protective: input.liftedAt ? "lifted" : "active",
    protectiveWarrant: !lastDecisive ? "unresolved" : lastDecisive.outcome === "retain" ? "warranted" : "unwarranted",
    restoration: original ? "original" : substitute ? "substitute" : input.liftedAt ? "none" : "not_due",
    substituteAdequacy: !original && substitute ? substitute.adequacy : null,
    reviewDue, overdue, unknowns, escalate: unknowns >= UNKNOWN_LIMIT, notes,
  };
}

/** §7.4 fourth clock: an obligation keeps its bearer and due date; a change of role does not discharge it. */
export function obligationState(o: { due_on: string | Date; fulfilled_on: string | Date | null }, today: string) {
  if (o.fulfilled_on) return "fulfilled" as const;
  return String(o.due_on instanceof Date ? o.due_on.toISOString() : o.due_on).slice(0, 10) < today ? ("overdue" as const) : ("open" as const);
}

// ---------------------------------------------------------------------------
// §10.1–§10.3 Study B: paired synthetic participation study (own seeds)
// ---------------------------------------------------------------------------

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const B_ARMS = ["app_direct", "assisted_direct", "app_scoped", "assisted_scoped", "assisted_dual", "dual_freeze", "dual_hold", "staff_equivalent", "dual_hold_no_recourse"] as const;
export type BArm = (typeof B_ARMS)[number];
type ArmRule = { assisted: boolean; checks: 0 | 1 | 2; freeze: boolean; hold: boolean; recourse: boolean };
const RULES: Record<BArm, ArmRule> = {
  app_direct: { assisted: false, checks: 0, freeze: false, hold: false, recourse: true },
  assisted_direct: { assisted: true, checks: 0, freeze: false, hold: false, recourse: true },
  app_scoped: { assisted: false, checks: 1, freeze: false, hold: false, recourse: true },
  assisted_scoped: { assisted: true, checks: 1, freeze: false, hold: false, recourse: true },
  assisted_dual: { assisted: true, checks: 2, freeze: false, hold: false, recourse: true },
  dual_freeze: { assisted: true, checks: 2, freeze: true, hold: false, recourse: true },
  dual_hold: { assisted: true, checks: 2, freeze: false, hold: true, recourse: true },
  // Same rules, time and resources as dual_hold by construction (§10.1): the subtraction test of software.
  staff_equivalent: { assisted: true, checks: 2, freeze: false, hold: true, recourse: true },
  dual_hold_no_recourse: { assisted: true, checks: 2, freeze: false, hold: true, recourse: false },
};

export type BCondition = { invalid: number; barrier: number; shared: number; budget: number; stock: number; errorProfile: "low" | "high" };
/** The 64 combinations of six binary dimensions (§10.1). Values are the book's stipulations. */
export function bConditions(): BCondition[] {
  const out: BCondition[] = [];
  for (let m = 0; m < 64; m++) out.push({
    invalid: m & 1 ? 0.2 : 0.05, barrier: m & 2 ? 0.55 : 0.15, shared: m & 4 ? 0.35 : 0, budget: m & 8 ? 320 : 120,
    stock: m & 16 ? 110 : 65, errorProfile: m & 32 ? "high" : "low",
  });
  return out;
}

type BCase = {
  invalid: boolean; hasApp: boolean; altReach: boolean; basicNeed: boolean; basicDeadline: number; elevDeadline: number;
  alert1: boolean; alert2: boolean; confirm: boolean; tie: number;
};

/** One world's constructed requests. Labels are set before observed signals, which are drawn from them. */
export function bWorld(c: BCondition, seed: number, n = 120): BCase[] {
  const r = mulberry(seed);
  const [miss, falseFlag] = c.errorProfile === "low" ? [0.1, 0.04] : [0.35, 0.15];
  return Array.from({ length: n }, () => {
    const invalid = r() < c.invalid, hasApp = r() >= c.barrier, altReach = r() < 0.82, basicNeed = r() < 0.75;
    const basicDeadline = 1 + Math.floor(r() * 6), elevDeadline = 1 + Math.floor(r() * 6);
    const sharedFail = r() < c.shared;
    const d1 = r(), d2 = r(), dc = r(), tie = r();
    const alert = (d: number) => (invalid ? !sharedFail && d >= miss : d < falseFlag);
    return { invalid, hasApp, altReach, basicNeed, basicDeadline, elevDeadline, alert1: alert(d1), alert2: alert(d2), confirm: invalid ? dc < 0.9 : dc < 0.1, tie };
  });
}

export type BOutcome = {
  legit: number; invalid: number; basic: number; unreached: number; capacityStops: number; deadlineLosses: number; stockouts: number;
  reviewWork: number; basicFreezes: number; unresolved: number; served: Set<number>;
};

export function bRun(arm: BArm, c: BCondition, cases: BCase[]): BOutcome {
  const rule = RULES[arm];
  const o: BOutcome = { legit: 0, invalid: 0, basic: 0, unreached: 0, capacityStops: 0, deadlineLosses: 0, stockouts: 0, reviewWork: 0, basicFreezes: 0, unresolved: 0, served: new Set() };
  let stock = c.stock, budget = c.budget, holds = 12;
  const reached = (k: BCase) => k.hasApp || (rule.assisted && k.altReach);
  const flaggedAtIntake = (k: BCase) => (rule.checks === 2 ? k.alert1 || k.alert2 : rule.checks === 1 ? k.alert1 : false);
  cases.forEach((k, i) => {
    if (!reached(k)) { o.unreached++; return; }
    const connect = k.hasApp ? 0 : 1;
    const flagged = flaggedAtIntake(k);
    const work = rule.checks + (flagged && rule.recourse ? 1 : 0);
    if (work > budget) { o.capacityStops++; return; }
    budget -= work; o.reviewWork += work;
    if (flagged && !rule.recourse) { o.unresolved++; return; }
    if (flagged && k.confirm) return; // blocked by review (rightly or wrongly)
    const time = connect + rule.checks + (flagged ? 2 : 0);
    let deadline = k.elevDeadline;
    // §9.1: a funded hold keeps the opportunity open while a flag is reviewed; it is not extra stock.
    if (flagged && time > deadline && rule.hold && holds > 0 && time <= deadline + 2) { holds--; deadline += 2; }
    if (time > deadline) { if (!k.invalid) o.deadlineLosses++; return; }
    if (stock <= 0) { o.stockouts++; return; }
    stock--;
    if (k.invalid) o.invalid++; else { o.legit++; o.served.add(i); }
  });
  // Basic assistance: a separate stock, allocated by deadline. Only the freeze arm reads the intake flag.
  let basicStock = c.stock;
  const queue = cases.map((k, i) => ({ k, i })).filter(({ k }) => k.basicNeed && reached(k))
    .sort((a, b) => a.k.basicDeadline - b.k.basicDeadline || a.k.tie - b.k.tie);
  for (const { k } of queue) {
    if (rule.freeze && flaggedAtIntake(k)) { o.basicFreezes++; continue; }
    if ((k.hasApp ? 0 : 1) > k.basicDeadline) continue;
    if (basicStock <= 0) break;
    basicStock--; o.basic++;
  }
  return o;
}

type Paired = { better: number; worse: number; tie: number; meanDiff: number };
function pair(a: number[], b: number[]): Paired {
  let better = 0, worse = 0, tie = 0, s = 0;
  a.forEach((x, i) => { const d = x - b[i]; s += d; if (d > 0) better++; else if (d < 0) worse++; else tie++; });
  return { better, worse, tie, meanDiff: a.length ? s / a.length : 0 };
}

/** §10.2–§10.3 panel over 64 conditions × seeds. Means are per world; nothing is combined into a score. */
export function studyB(seeds = 8) {
  const conds = bConditions();
  const per: Record<BArm, Omit<BOutcome, "served">[]> = Object.fromEntries(B_ARMS.map((a) => [a, []])) as never;
  const shared: boolean[] = [];
  let staffIdentical = true, freezeElevatedIdentical = true, freezeNeverIncreasesBasic = true;
  const holdGains: number[] = [], holdLosses: number[] = [];
  for (let s = 0; s < seeds; s++) conds.forEach((c, ci) => {
    const cases = bWorld(c, 7919 * (s + 1) + 104729 * ci);
    const out = Object.fromEntries(B_ARMS.map((a) => [a, bRun(a, c, cases)])) as Record<BArm, BOutcome>;
    for (const a of B_ARMS) { const { served, ...rest } = out[a]; void served; per[a].push(rest); }
    shared.push(c.shared > 0);
    const sameElev = (x: BOutcome, y: BOutcome) => x.legit === y.legit && x.invalid === y.invalid;
    if (!sameElev(out.staff_equivalent, out.dual_hold) || out.staff_equivalent.basic !== out.dual_hold.basic) staffIdentical = false;
    if (!sameElev(out.dual_freeze, out.assisted_dual)) freezeElevatedIdentical = false;
    if (out.dual_freeze.basic > out.assisted_dual.basic) freezeNeverIncreasesBasic = false;
    holdGains.push([...out.dual_hold.served].filter((i) => !out.assisted_dual.served.has(i)).length);
    holdLosses.push([...out.assisted_dual.served].filter((i) => !out.dual_hold.served.has(i)).length);
  });
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const keys = ["legit", "invalid", "basic", "unreached", "capacityStops", "deadlineLosses", "stockouts", "reviewWork", "basicFreezes", "unresolved"] as const;
  const rows = B_ARMS.map((a) => ({ arm: a, ...Object.fromEntries(keys.map((k) => [k, mean(per[a].map((x) => x[k]))])) })) as ({ arm: BArm } & Record<(typeof keys)[number], number>)[];
  const col = (a: BArm, k: (typeof keys)[number]) => per[a].map((x) => x[k]);
  const sharedSplit = (a: BArm) => ({
    without: mean(per[a].filter((_, i) => !shared[i]).map((x) => x.invalid)),
    with: mean(per[a].filter((_, i) => shared[i]).map((x) => x.invalid)),
  });
  return {
    worlds: conds.length * seeds, casesPerWorld: 120, rows,
    contrasts: {
      dualVsScopedInvalid: pair(col("assisted_dual", "invalid"), col("assisted_scoped", "invalid")),
      dualVsScopedLegit: pair(col("assisted_dual", "legit"), col("assisted_scoped", "legit")),
      assistedVsAppBasic: pair(col("assisted_direct", "basic"), col("app_direct", "basic")),
      freezeVsDualBasic: pair(col("dual_freeze", "basic"), col("assisted_dual", "basic")),
      holdVsDualLegit: pair(col("dual_hold", "legit"), col("assisted_dual", "legit")),
      holdGains: mean(holdGains), holdLosses: mean(holdLosses),
    },
    commonFailure: { assisted_scoped: sharedSplit("assisted_scoped"), assisted_dual: sharedSplit("assisted_dual"), dual_hold: sharedSplit("dual_hold") },
    invariants: { staffIdentical, freezeElevatedIdentical, freezeNeverIncreasesBasic },
  };
}

/** §10.2, §10.3 book means (512 worlds of the book's seeds) for display beside this build's own-seed run. */
export const STUDY_B_BOOK: Record<BArm, { legit: number; invalid: number; basic: number; unreached: number; reviewWork: number }> = {
  app_direct: { legit: 62.66, invalid: 7.56, basic: 57.84, unreached: 40.81, reviewWork: 0 },
  assisted_direct: { legit: 77.13, invalid: 10.0, basic: 75.31, unreached: 7.56, reviewWork: 0 },
  app_scoped: { legit: 61.98, invalid: 3.47, basic: 57.84, unreached: 40.81, reviewWork: 90.41 },
  assisted_scoped: { legit: 74.89, invalid: 4.18, basic: 75.31, unreached: 7.56, reviewWork: 124.39 },
  assisted_dual: { legit: 50.62, invalid: 1.92, basic: 75.31, unreached: 7.56, reviewWork: 185.67 },
  dual_freeze: { legit: 50.62, invalid: 1.92, basic: 62.73, unreached: 7.56, reviewWork: 185.67 },
  dual_hold: { legit: 52.19, invalid: 1.94, basic: 75.31, unreached: 7.56, reviewWork: 185.67 },
  staff_equivalent: { legit: 52.19, invalid: 1.94, basic: 75.31, unreached: 7.56, reviewWork: 185.67 },
  dual_hold_no_recourse: { legit: 48.74, invalid: 1.78, basic: 75.31, unreached: 7.56, reviewWork: 172.44 },
};
