/**
 * Recourse After Approval (research supplement, 3 Dec 2026) — pure logic, no I/O.
 *
 * A favourable score is neither a lease nor a means of keeping one. Approval, a timely decision, an
 * offered unit, a signed contract, possession and continued residence are separate states; a later one
 * never stands in for an earlier one, and none is inferred from another. Guarantees are reserved
 * capacity, not payments. Nothing here is a person score.
 */

// ---------------------------------------------------------------------------
// §2 Operational states of one case
// ---------------------------------------------------------------------------

export const ACCESS_STAGES = [
  "reached", "approved_conditional", "approved", "timely", "unit_offered", "contract_signed", "moved_in", "retained_30", "retained_90",
  "exited_agreed", "access_lost", "support_lapsed", "support_restored",
] as const;
export type AccessStage = (typeof ACCESS_STAGES)[number];

/** The chain that must hold in order: M ≤ C ≤ U ≤ T ≤ A (approval may be conditional on an unfunded guarantee). */
export const CHAIN: AccessStage[] = ["approved", "timely", "unit_offered", "contract_signed", "moved_in", "retained_30", "retained_90"];

/** Which stage each requires to have been recorded first. */
export const REQUIRES: Partial<Record<AccessStage, AccessStage[]>> = {
  timely: ["approved"],
  unit_offered: ["timely"],
  contract_signed: ["unit_offered"],
  moved_in: ["contract_signed"],
  retained_30: ["moved_in"],
  retained_90: ["retained_30"],
  exited_agreed: ["moved_in"],
  access_lost: ["moved_in"],
  support_restored: ["support_lapsed"],
};

/** Possession and continuity need independent evidence (§2: "real possession would require independent evidence"). */
export const NEEDS_EVIDENCE: AccessStage[] = ["contract_signed", "moved_in", "retained_30", "retained_90", "exited_agreed", "access_lost"];

/** The three clocks (§15; Book I §5): credit, system, body. */
export const STAGE_CLOCK: Record<AccessStage, "credit" | "system" | "bodily"> = {
  reached: "system", approved_conditional: "credit", approved: "credit", timely: "system", unit_offered: "system", contract_signed: "system",
  moved_in: "bodily", retained_30: "bodily", retained_90: "bodily", exited_agreed: "bodily", access_lost: "bodily", support_lapsed: "bodily", support_restored: "bodily",
};

export type AccessEvent = { stage: AccessStage; occurred_on: string; guarantee_funded?: boolean | null };

/** Problems with recording `next` given the events already recorded. */
export function accessProblems(events: AccessEvent[], next: { stage: AccessStage; occurred_on: string; evidence?: string | null }): string[] {
  const have = new Set(events.map((e) => e.stage));
  const p: string[] = [];
  for (const r of REQUIRES[next.stage] ?? []) {
    // A conditional approval does not satisfy "approved": the guarantee behind it is not funded.
    if (!have.has(r)) p.push(`requires_${r}`);
  }
  const repeatable: AccessStage[] = ["support_lapsed", "support_restored"];
  if (have.has(next.stage) && !repeatable.includes(next.stage)) p.push("already_recorded");
  if (NEEDS_EVIDENCE.includes(next.stage) && !next.evidence?.trim()) p.push("evidence_required");
  if ((next.stage === "exited_agreed" && have.has("access_lost")) || (next.stage === "access_lost" && have.has("exited_agreed"))) p.push("exit_already_recorded");
  for (const r of REQUIRES[next.stage] ?? []) {
    const prev = events.find((e) => e.stage === r);
    if (prev && prev.occurred_on > next.occurred_on) p.push("before_prerequisite");
  }
  if (next.stage === "support_restored") {
    const lapses = events.filter((e) => e.stage === "support_lapsed").length, restores = events.filter((e) => e.stage === "support_restored").length;
    if (restores >= lapses) p.push("no_open_lapse");
  }
  return [...new Set(p)];
}

export type AccessReading = {
  furthest: AccessStage | null;
  /** Where the chain stopped: approval without access is the central finding of the supplement. */
  gap: "not_reached" | "no_approval" | "conditional_unfunded" | "approved_not_timely" | "timely_no_unit" | "unit_no_contract" | "contract_no_possession" | "possessed" | "retained_90";
  route: "uninterrupted" | "recovered" | "interrupted" | "never_effective";
  clocks: Record<"credit" | "system" | "bodily", number>;
  ended: "exited_agreed" | "access_lost" | null;
};

/** The furthest chain state, where it stopped, and the continuity of support (Book VII §3). */
export function accessReading(events: AccessEvent[]): AccessReading {
  const has = (s: AccessStage) => events.some((e) => e.stage === s);
  const furthest = [...CHAIN].reverse().find(has) ?? (has("approved_conditional") ? "approved_conditional" : has("reached") ? "reached" : null);
  const gap: AccessReading["gap"] =
    has("retained_90") ? "retained_90"
    : has("moved_in") ? "possessed"
    : has("contract_signed") ? "contract_no_possession"
    : has("unit_offered") ? "unit_no_contract"
    : has("timely") ? "timely_no_unit"
    : has("approved") ? "approved_not_timely"
    : has("approved_conditional") ? "conditional_unfunded"
    : has("reached") ? "no_approval" : "not_reached";
  const lapses = events.filter((e) => e.stage === "support_lapsed").length;
  const restores = events.filter((e) => e.stage === "support_restored").length;
  // A lapse in support during handoff remains a lapse even if the endpoint is recovered.
  const route: AccessReading["route"] = !has("contract_signed") ? "never_effective" : lapses === 0 ? "uninterrupted" : restores >= lapses ? "recovered" : "interrupted";
  const clocks = { credit: 0, system: 0, bodily: 0 };
  for (const e of events) clocks[STAGE_CLOCK[e.stage]]++;
  return { furthest, gap, route, clocks, ended: has("access_lost") ? "access_lost" : has("exited_agreed") ? "exited_agreed" : null };
}

/** Org funnel: counts per chain stage, never a rate per person. */
export function funnel(cases: AccessEvent[][]) {
  const count = (s: AccessStage) => cases.filter((evs) => evs.some((e) => e.stage === s)).length;
  const stages = Object.fromEntries(["reached", "approved_conditional", ...CHAIN].map((s) => [s, count(s as AccessStage)])) as Record<string, number>;
  const gaps: Record<string, number> = {};
  for (const evs of cases) { const g = accessReading(evs).gap; gaps[g] = (gaps[g] ?? 0) + 1; }
  return { cases: cases.length, stages, gaps, approvedNotMovedIn: stages.approved - stages.moved_in };
}

// ---------------------------------------------------------------------------
// §2 Paired estimands
// ---------------------------------------------------------------------------

/** gains = Σ M(p)[1−M(0)], losses = Σ [1−M(p)]M(0), net = gains − losses. Not displacement chains. */
export function paired(Mp: boolean[], M0: boolean[]) {
  let gains = 0, losses = 0;
  for (let i = 0; i < Mp.length; i++) { if (Mp[i] && !M0[i]) gains++; if (!Mp[i] && M0[i]) losses++; }
  return { gains, losses, net: gains - losses };
}

// ---------------------------------------------------------------------------
// §2 "A reserve is not a payment": the issuer's ledger
// ---------------------------------------------------------------------------

export const CAP_YEN = 210_000;

export type ReserveEvent =
  | { kind: "fund"; amount: number }
  | { kind: "commit"; id: string; cap: number }
  | { kind: "claim"; id: string; amount: number }
  | { kind: "release"; id: string }
  | { kind: "sponsor_exit" };

export type ReserveState = {
  liquid: number;
  outstanding: number;
  committedGross: number;
  paidClaims: number;
  runOffClaims: number;
  minHeadroom: number;
  denials: { headroom: number; sponsorExit: number };
  exited: boolean;
  open: Record<string, number>;
};

export function emptyReserve(): ReserveState {
  return { liquid: 0, outstanding: 0, committedGross: 0, paidClaims: 0, runOffClaims: 0, minHeadroom: Infinity, denials: { headroom: 0, sponsorExit: 0 }, exited: false, open: {} };
}

/** New commitments only if B − E ≥ cap; none after a sponsor exit. Old ones stay funded (run-off). */
export function admissible(s: ReserveState, cap: number): "ok" | "headroom" | "sponsor_exit" {
  if (s.exited) return "sponsor_exit";
  return s.liquid - s.outstanding >= cap ? "ok" : "headroom";
}

/** Applies one event. A paid claim reduces cash and the outstanding cap by the same amount; release frees the residual. */
export function applyReserve(s0: ReserveState, e: ReserveEvent): ReserveState {
  const s: ReserveState = { ...s0, denials: { ...s0.denials }, open: { ...s0.open } };
  switch (e.kind) {
    case "fund": s.liquid += e.amount; break;
    case "sponsor_exit": s.exited = true; break;
    case "commit": {
      const a = admissible(s, e.cap);
      if (a === "headroom") { s.denials.headroom++; return s; }
      if (a === "sponsor_exit") { s.denials.sponsorExit++; return s; }
      s.open[e.id] = e.cap; s.outstanding += e.cap; s.committedGross += e.cap;
      break;
    }
    case "claim": {
      const cap = s.open[e.id];
      if (cap === undefined) throw new Error("claim_without_commitment");
      const pay = Math.min(e.amount, cap);
      s.liquid -= pay; s.outstanding -= cap; s.paidClaims += pay; if (s.exited) s.runOffClaims += pay;
      delete s.open[e.id];
      break;
    }
    case "release": {
      const cap = s.open[e.id];
      if (cap === undefined) return s;
      s.outstanding -= cap; delete s.open[e.id];
      break;
    }
  }
  s.minHeadroom = Math.min(s.minHeadroom, s.liquid - s.outstanding);
  return s;
}

export function runReserve(events: ReserveEvent[]): ReserveState {
  return events.reduce(applyReserve, emptyReserve());
}

/**
 * §2 / Book I ch. 16: six successes, four of which were already reachable direct leases now guaranteed.
 * ¥1.26m committed, ¥840k covering already reachable leases, ¥2.94m residual of ¥4.2m. The same headline
 * could instead be six additional leases: the success count does not identify which.
 */
export function sixCase(facility = 4_200_000, cap = CAP_YEN) {
  const cases = [...Array(4).fill({ alreadyReachable: true }), ...Array(2).fill({ alreadyReachable: false })] as { alreadyReachable: boolean }[];
  const s = runReserve([{ kind: "fund", amount: facility }, ...cases.map((_, i) => ({ kind: "commit" as const, id: `c${i}`, cap }))]);
  return {
    successes: cases.length,
    committed: s.committedGross,
    coveringReachable: cases.filter((c) => c.alreadyReachable).length * cap,
    additional: cases.filter((c) => !c.alreadyReachable).length,
    residual: s.liquid - s.outstanding,
    alternativeHeadline: { successes: cases.length, additional: cases.length },
  };
}

// ---------------------------------------------------------------------------
// §7, §11 Operational subtraction: the staffed control arm
// ---------------------------------------------------------------------------

/**
 * Before attributing an outcome to software, compare with the same contracts run by staff.
 * Equal outcomes: withdraw the platform, keep contracts, staff, records and every valid claim.
 */
export function subtractionVerdict(platform: { moveIns: number; cost: number }, staffed: { moveIns: number; cost: number }, minDifference = 0) {
  const diff = platform.moveIns - staffed.moveIns;
  if (Math.abs(diff) <= minDifference) return { verdict: "platform_redundant" as const, diff, costDiff: platform.cost - staffed.cost };
  return { verdict: diff > 0 ? "platform_adds_access" as const : "platform_loses_access" as const, diff, costDiff: platform.cost - staffed.cost };
}

// ---------------------------------------------------------------------------
// Book VII §3: the eight-stage transaction (moved here from Phase 3)
// ---------------------------------------------------------------------------

export const TRANSACTION_STAGES = ["approach", "describe", "offer_reserve", "accept", "execute", "check_delivery", "dispute_repair", "reconcile"] as const;
export type TransactionStage = (typeof TRANSACTION_STAGES)[number];

/** How the housing chain maps onto the eight stages. Stages with no housing event stay unobserved. */
export const STAGE_TO_TRANSACTION: Partial<Record<AccessStage, TransactionStage>> = {
  reached: "approach", approved_conditional: "describe", approved: "describe", timely: "offer_reserve", unit_offered: "offer_reserve",
  contract_signed: "accept", moved_in: "execute", retained_30: "check_delivery", retained_90: "check_delivery",
  access_lost: "dispute_repair", support_lapsed: "dispute_repair", support_restored: "dispute_repair", exited_agreed: "reconcile",
};

export function transactionView(events: AccessEvent[]) {
  return TRANSACTION_STAGES.map((st) => ({ stage: st, events: events.filter((e) => STAGE_TO_TRANSACTION[e.stage] === st).length }));
}

/** A hold must be secured before the opportunity expires; a later status change cannot reopen an expired slot. */
export function holdSecuredInTime(securedOn: string, expiresOn: string): boolean {
  return securedOn <= expiresOn;
}

// ---------------------------------------------------------------------------
// §3–§7 First panel, re-implemented with this project's own seeds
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
function gauss(r: () => number) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }

export const ARMS = ["ordinary", "individual", "temporal", "hold", "guarantee", "hold_guarantee", "cscs_unprotected", "cscs_protected", "staffed", "cscs_faster", "cscs_slower"] as const;
export type Arm = (typeof ARMS)[number];

export type Scenario = { scarce: boolean; drift: boolean; capture: boolean; smallFacility: boolean; shock: boolean };
export function scenarios(): Scenario[] {
  const out: Scenario[] = [];
  for (let i = 0; i < 32; i++) out.push({ scarce: !!(i & 1), drift: !!(i & 2), capture: !!(i & 4), smallFacility: !!(i & 8), shock: !!(i & 16) });
  return out;
}

const WAVES = 4, PER_WAVE = 160;

type Person = {
  wave: number; vulnerable: boolean; capacity: number; proxy: boolean; error: boolean; afford: boolean; reachable: boolean;
  aMax: number; bMax: number; budget: number; deadline: number; delay: number; priority: number; claimDraw: number; claimSize: number; honor: number; disturb: number;
};

/** One seed's population and every exogenous draw, shared by all arms (paired comparison). */
export function population(seed: number): Person[] {
  const r = mulberry(seed * 7919 + 17);
  const ps: Person[] = [];
  const waveDisturb = Array.from({ length: WAVES }, () => gauss(r) * 0.045);
  for (let w = 0; w < WAVES; w++) for (let i = 0; i < PER_WAVE; i++) {
    const vulnerable = r() < 0.5;
    ps.push({
      wave: w, vulnerable,
      capacity: (vulnerable ? -0.02 : 0.12) + gauss(r) * 0.3,
      proxy: r() < (vulnerable ? 0.5 : 0.15),
      error: r() < 0.3,
      afford: r() < (vulnerable ? 0.7 : 0.88),
      reachable: r() < (vulnerable ? 0.62 : 0.85),
      aMax: Math.floor(r() * 5), bMax: Math.floor(r() * 5), budget: 2 + Math.floor(r() * 5),
      deadline: 2 + Math.floor(r() * 8), delay: 2 + Math.floor(r() * 6),
      priority: r(), claimDraw: r(), claimSize: 70_000 + Math.floor(r() * 140_001), honor: r(), disturb: waveDisturb[w],
    });
  }
  return ps;
}

export type ArmResult = {
  arm: Arm; approvals: number; conditional: number; timely: number; moveIns: number; guarantees: number; oldDirectG: number; fundDenials: number;
  operatorCost: number; actionCost: number; ownerFees: number; minHeadroom: number; paidClaims: number; actionsRecommended: number; actionsInvalid: number;
  vulnerableMoveIns: number; unreachedMoveIns: number; M: boolean[]; A: boolean[]; T: boolean[]; G: boolean[]; D0: boolean[];
};

const POWERS: Record<Arm, { action?: "static" | "temporal"; hold?: boolean; guarantee?: boolean; amend?: boolean; protect?: boolean; platform?: boolean; shift?: number }> = {
  ordinary: {}, individual: { action: "static" }, temporal: { action: "temporal" }, hold: { hold: true }, guarantee: { guarantee: true },
  hold_guarantee: { hold: true, guarantee: true },
  cscs_unprotected: { hold: true, guarantee: true, amend: true, platform: true },
  cscs_protected: { hold: true, guarantee: true, amend: true, protect: true, platform: true },
  staffed: { hold: true, guarantee: true, amend: true, protect: true },
  cscs_faster: { hold: true, guarantee: true, amend: true, protect: true, platform: true, shift: -2 },
  cscs_slower: { hold: true, guarantee: true, amend: true, protect: true, platform: true, shift: 2 },
};

/** One arm in one scenario on one seed's population. Deterministic. */
export function runArm(arm: Arm, sc: Scenario, ps: Person[]): ArmResult {
  const pw = POWERS[arm];
  const K = sc.scarce ? 55 : 125;
  const drift = sc.drift ? 0.035 : 0;
  let reserve = runReserve([{ kind: "fund", amount: (sc.smallFacility ? 20 : 60) * CAP_YEN }]);
  const n = ps.length;
  const A = Array(n).fill(false) as boolean[], T = Array(n).fill(false) as boolean[], M = Array(n).fill(false) as boolean[], G = Array(n).fill(false) as boolean[];
  const D0 = ps.map((p) => p.capacity - 0.24 * +p.proxy - 0.28 * +p.error >= 0 && p.afford);
  let conditional = 0, fundDenials = 0, operatorCost = 0, actionCost = 0, ownerFees = 0, actionsRecommended = 0, actionsInvalid = 0;
  let amended = false, proxyWitnesses = 0, guaranteesIssuedBefore = false;
  const commitWave: Record<string, number> = {};
  for (let w = 0; w < WAVES; w++) {
    // Expire commitments after a two-wave live window; claims fall due at expiry.
    for (const [id, cw] of Object.entries(commitWave)) if (w - cw >= 2) {
      const i = +id;
      const rate = sc.shock && (ps[i].wave === 1 || ps[i].wave === 2) ? 0.65 : 0.1;
      reserve = applyReserve(reserve, ps[i].claimDraw < rate ? { kind: "claim", id, amount: ps[i].claimSize } : { kind: "release", id });
      delete commitWave[id];
    }
    const captured = sc.capture && !pw.protect && guaranteesIssuedBefore;
    type Cand = { i: number; day: number; needsG: boolean; deadline: number; held: boolean };
    const cands: Cand[] = [];
    let holdsLeft = pw.hold ? 12 : 0;
    const waveIdx = ps.map((p, i) => [p, i] as const).filter(([p]) => p.wave === w);
    for (const [p, i] of waveIdx) {
      let score = p.capacity - (amended ? 0 : 0.24 * +p.proxy) - 0.28 * +p.error;
      const direct = score >= 0 && p.afford;
      let day = 1, deadline = p.deadline, needsG = false, recommended = false;
      if (direct) {
        // Owner capture: a new requirement forces a guarantee and a fee on 60% of direct candidates.
        if (captured && p.priority < 0.6) needsG = true;
        A[i] = true;
      } else {
        if (!p.reachable || !p.afford) continue;
        // Review removes the recording error, after a delay; delayed decisions drift.
        let delay = Math.max(1, p.delay + (pw.shift ?? 0));
        operatorCost += 1.5 * 3500;
        score += 0.28 * +p.error;
        if (!amended && p.proxy && score < 0 && score + 0.24 >= 0) proxyWitnesses++;
        if (pw.action && score < 0) {
          const expected = pw.action === "temporal" ? drift : 0;
          let best: { a: number; b: number; cost: number } | null = null;
          for (let a = 0; a <= p.aMax; a++) for (let b = 0; b <= p.bMax; b++) {
            if (a + 2 * b > p.budget) continue;
            const dur = a + 2 * b;
            if (score + 0.12 * a + 0.08 * b - expected * (dur + delay) >= 0 && (!best || dur < best.cost)) best = { a, b, cost: dur };
          }
          if (best && best.cost > 0) {
            actionsRecommended++; recommended = true;
            score += 0.12 * best.a + 0.08 * best.b;
            delay += best.cost;
            actionCost += best.cost * 10_000;
          }
        }
        const atDecision = score - drift * delay + p.disturb;
        if (recommended && atDecision < 0) actionsInvalid++;
        day = delay;
        if (atDecision >= 0) A[i] = true;
        else if (pw.guarantee && atDecision >= -0.35) { needsG = true; conditional++; A[i] = true; }
        else continue;
      }
      const held = holdsLeft > 0 && !direct && day > deadline && day <= deadline + 6 && p.honor < 0.9;
      if (holdsLeft > 0 && !direct && day > deadline && day <= deadline + 6) { holdsLeft--; operatorCost += 8000 + 0.5 * 3500; }
      if (held) deadline += 6;
      if (day <= deadline) { T[i] = true; cands.push({ i, day, needsG, deadline, held }); }
    }
    // Honored holds first (their units are reserved), then the queue by decision day and priority.
    cands.sort((x, y) => (+y.held - +x.held) || (x.day - y.day) || (ps[x.i].priority - ps[y.i].priority));
    let units = K;
    let issuedThisWave = false;
    for (const c of cands) {
      if (units <= 0) break;
      // An honoured hold removes its unit from the common queue even if the allocation then fails.
      if (c.held) units--;
      if (c.needsG) {
        if (!pw.guarantee && !captured) continue;
        const ad = admissible(reserve, CAP_YEN);
        if (ad !== "ok") { fundDenials++; reserve = applyReserve(reserve, { kind: "commit", id: String(c.i), cap: CAP_YEN }); continue; }
        reserve = applyReserve(reserve, { kind: "commit", id: String(c.i), cap: CAP_YEN });
        commitWave[String(c.i)] = w;
        G[c.i] = true; issuedThisWave = true;
        operatorCost += 0.5 * 3500;
        if (captured && D0[c.i]) ownerFees += 12_000;
      }
      M[c.i] = true; if (!c.held) units--;
    }
    if (issuedThisWave) guaranteesIssuedBefore = true;
    if (pw.amend && !amended && proxyWitnesses >= 5) amended = true; // effective next wave
    if (pw.platform) operatorCost += 120_000;
  }
  for (const id of Object.keys(commitWave)) {
    const i = +id;
    const rate = sc.shock && (ps[i].wave === 1 || ps[i].wave === 2) ? 0.65 : 0.1;
    if (ps[i].claimDraw < rate) reserve = applyReserve(reserve, { kind: "claim", id, amount: ps[i].claimSize });
  }
  operatorCost += reserve.paidClaims;
  return {
    arm, approvals: A.filter(Boolean).length, conditional, timely: T.filter(Boolean).length, moveIns: M.filter(Boolean).length,
    guarantees: G.filter(Boolean).length, oldDirectG: G.filter((g, i) => g && D0[i]).length, fundDenials,
    operatorCost, actionCost, ownerFees, minHeadroom: reserve.minHeadroom, paidClaims: reserve.paidClaims, actionsRecommended, actionsInvalid,
    vulnerableMoveIns: M.filter((m, i) => m && ps[i].vulnerable).length, unreachedMoveIns: M.filter((m, i) => m && !ps[i].reachable).length,
    M, A, T, G, D0,
  };
}

export type PanelRow = { arm: Arm; approvals: number; moveIns: number; gains: number; losses: number; net: number; guarantees: number; fundDenials: number; operatorCost: number; actionCost: number; ownerFees: number; negative: number; runs: number };

/** The panel over 32 scenarios × seeds. Means per 640 referrals; nonpositive conditions are counted, never dropped. */
export function panel(seeds: number[], filter?: (s: Scenario) => boolean) {
  const sum: Record<Arm, PanelRow> = Object.fromEntries(ARMS.map((a) => [a, { arm: a, approvals: 0, moveIns: 0, gains: 0, losses: 0, net: 0, guarantees: 0, fundDenials: 0, operatorCost: 0, actionCost: 0, ownerFees: 0, negative: 0, runs: 0 }])) as Record<Arm, PanelRow>;
  const violations: string[] = [];
  let staffedIdentical = true;
  for (const seed of seeds) {
    const ps = population(seed);
    for (const sc of scenarios().filter(filter ?? (() => true))) {
      const base = runArm("ordinary", sc, ps);
      const res = Object.fromEntries(ARMS.map((a) => [a, a === "ordinary" ? base : runArm(a, sc, ps)])) as Record<Arm, ArmResult>;
      for (const a of ARMS) {
        const r = res[a];
        const pr = paired(r.M, base.M);
        for (let i = 0; i < r.M.length; i++) {
          if (r.M[i] && !r.T[i]) violations.push(`${a}:M>T`);
          if (r.T[i] && !r.A[i]) violations.push(`${a}:T>A`);
          if (r.G[i] && !r.M[i]) violations.push(`${a}:G>M`);
        }
        if (r.moveIns > WAVES * (sc.scarce ? 55 : 125)) violations.push(`${a}:inventory`);
        if (r.minHeadroom < 0) violations.push(`${a}:overcommitted`);
        if (pr.gains - pr.losses !== r.moveIns - base.moveIns) violations.push(`${a}:net_identity`);
        const s = sum[a];
        s.approvals += r.approvals; s.moveIns += r.moveIns; s.gains += pr.gains; s.losses += pr.losses; s.net += pr.net; s.guarantees += r.guarantees;
        s.fundDenials += r.fundDenials; s.operatorCost += r.operatorCost; s.actionCost += r.actionCost; s.ownerFees += r.ownerFees; s.negative += pr.net < 0 ? 1 : 0; s.runs++;
      }
      const p = res.cscs_protected, st = res.staffed;
      if (p.moveIns !== st.moveIns || p.M.some((m, i) => m !== st.M[i]) || p.guarantees !== st.guarantees) staffedIdentical = false;
    }
  }
  const rows = ARMS.map((a) => {
    const s = sum[a], k = s.runs || 1;
    return { ...s, approvals: s.approvals / k, moveIns: s.moveIns / k, gains: s.gains / k, losses: s.losses / k, net: s.net / k, guarantees: s.guarantees / k, fundDenials: s.fundDenials / k, operatorCost: s.operatorCost / k, actionCost: s.actionCost / k, ownerFees: s.ownerFees / k };
  });
  const platformCost = rows.find((r) => r.arm === "cscs_protected")!.operatorCost - rows.find((r) => r.arm === "staffed")!.operatorCost;
  return { rows, violations: [...new Set(violations)], staffedIdentical, platformCostPerRun: platformCost, referrals: WAVES * PER_WAVE, seeds, conditions: rows[0].runs };
}
