/**
 * Phase 11 §7 — Recourse after Approval, second panel (§8–§9, Tables 6–7): institutional stress tests.
 *
 * Independent reimplementation. Same four waves, populations, score model and 32 scenarios as the first
 * panel (core.ts), seeds 0–7, eight institutional profiles and eleven arms. Stage draws are new and
 * independent, conditional on seed, wave and stage (institutional stages also on the scenario: one history per run). Probabilities printed in §9 are used as printed:
 * participation 0.75, support 0.75, quorum ≥ max(3, half the affected), strict majority, owner 0.65,
 * issuer 0.80, activation one or two waves later (equal), activation failure 0.20; breach 0.65,
 * detection 0.60, restoration 0.55; top-up ¥1.26m per later wave up to ¥3.78m; continuity hazards
 * 0.035 + 0.12·thin + 0.08·shock (30 days) and 0.045 + 0.15·thin + 0.12·shock (90 days).
 * Chosen here (not fixed by the text, so the numbers are not the book's): the random streams, the
 * applicant margin distribution (uniform ¥0–60,000 before fee), the delayed-release matching pass,
 * and the reading of "sponsor exit" as joint replenishment whose top-ups stop at wave 2 (one top-up at
 * wave 1), since Table 6 describes it as "replenishment stops at wave 2".
 *
 * Endpoints are kept apart: approval, timely decision, actual access (move-in), continuation at 30 and
 * 90 days, lapse (approval that expired before allocation; exits after access) and recovery (access
 * reached only through an honoured hold past the original deadline). Nothing is combined into one score.
 */
import { ARMS as ARMS1, CAP_YEN, admissible, applyReserve, mulberry, paired, population, runArm, runReserve, scenarios, type Arm as Arm1, type ReserveState, type Scenario } from "./core";

export const PROFILES = ["ideal", "immediate_release", "delayed_release", "political_friction", "contract_friction", "joint_stress", "joint_replenishment", "sponsor_exit"] as const;
export type Profile = (typeof PROFILES)[number];
export const ARMS2 = ["ordinary", "temporal", "full", "staffed", "no_hold", "no_guarantee", "no_amend", "rule_only", "hybrid", "faster", "slower"] as const;
export type Arm2 = (typeof ARMS2)[number];

type Powers = { action?: "static" | "temporal"; hold?: boolean; guarantee?: boolean; amend?: boolean; protect?: boolean; platform?: boolean; shift?: number };
const FULL: Powers = { hold: true, guarantee: true, amend: true, protect: true, platform: true };
export const POWERS2: Record<Arm2, Powers> = {
  ordinary: {}, temporal: { action: "temporal" }, full: FULL, staffed: { ...FULL, platform: false },
  no_hold: { ...FULL, hold: false }, no_guarantee: { ...FULL, guarantee: false }, no_amend: { ...FULL, amend: false },
  rule_only: { amend: true, protect: true, platform: true }, hybrid: { ...FULL, action: "temporal" },
  faster: { ...FULL, shift: -2 }, slower: { ...FULL, shift: 2 },
};
/** Arms of the second panel that coincide with first-panel arms (used for the exact regression under "ideal"). */
export const SAME_AS_PANEL1: Partial<Record<Arm2, Arm1>> = { ordinary: "ordinary", temporal: "temporal", full: "cscs_protected", staffed: "staffed", faster: "cscs_faster", slower: "cscs_slower" };

type Inst = { release: "none" | "immediate" | "delayed"; political: boolean; contract: boolean; replenish: "none" | "all" | "first_then_exit" };
export const PROFILE_INST: Record<Profile, Inst> = {
  ideal: { release: "none", political: false, contract: false, replenish: "none" },
  immediate_release: { release: "immediate", political: false, contract: false, replenish: "none" },
  delayed_release: { release: "delayed", political: false, contract: false, replenish: "none" },
  political_friction: { release: "none", political: true, contract: false, replenish: "none" },
  contract_friction: { release: "none", political: false, contract: true, replenish: "none" },
  joint_stress: { release: "delayed", political: true, contract: true, replenish: "none" },
  joint_replenishment: { release: "delayed", political: true, contract: true, replenish: "all" },
  sponsor_exit: { release: "delayed", political: true, contract: true, replenish: "first_then_exit" },
};

const WAVES = 4;
const TOPUP = 6 * CAP_YEN; // ¥1.26m
const STAGE = { vote: 1, assent: 2, activation: 3, breach: 4, detect: 5, restore: 6, continuity: 7, margin: 8 } as const;
const stream = (seed: number, wave: number, stage: number) => mulberry(((seed + 1) * 1_000_003 + wave * 7_919 + stage * 104_729) >>> 0);
/** Institutional events (vote, assent, activation, breach, detection, restoration) are drawn per run: one stream
 * per (seed, scenario, wave, stage), common to every arm so arms stay paired. Person-level draws (margins,
 * continuity) stay per seed, like the population itself. */
const scIndex = (sc: Scenario) => +sc.scarce | (+sc.drift << 1) | (+sc.capture << 2) | (+sc.smallFacility << 3) | (+sc.shock << 4);
const runStream = (seed: number, sc: Scenario, wave: number, stage: number) => mulberry(((seed + 1) * 1_000_003 + (scIndex(sc) + 1) * 15_485_863 + wave * 7_919 + stage * 104_729) >>> 0);

export type AuthTrace = { proposals: number; signatures: number; activations: number; failedActivations: number; pendingAtHorizon: boolean; effective: boolean };
export type BreachTrace = { breaches: number; detected: number; pausedWaves: number; restored: number; blockedByPause: number };
export type RunOffStep = { wave: number; event: "topup" | "exit" | "claim" | "release"; id?: string; liquid: number; outstanding: number };
export type Arm2Result = {
  arm: Arm2; profile: Profile; approvals: number; timely: number; moveIns: number; retained30: number; retained90: number; lapsedApprovals: number; exits30: number; exits90: number; recovered: number;
  guarantees: number; oldDirectG: number; fundDenials: number; exitDenials: number; ownerFees: number; operatorCost: number; paidClaims: number; runOffClaims: number; topups: number; minHeadroom: number;
  auth: AuthTrace; breach: BreachTrace; runOff: RunOffStep[]; openAtExit: string[]; reserve: ReserveState;
  M: boolean[]; R90: boolean[]; A: boolean[]; T: boolean[]; G: boolean[]; reachable: boolean[];
};

/** One arm under one institutional profile in one scenario. Deterministic in (seed, scenario). */
export function runArm2(arm: Arm2, profile: Profile, sc: Scenario, seed: number, ps = population(seed)): Arm2Result {
  const pw = POWERS2[arm], inst = PROFILE_INST[profile];
  const K = sc.scarce ? 55 : 125, drift = sc.drift ? 0.035 : 0, n = ps.length;
  let reserve = runReserve([{ kind: "fund", amount: (sc.smallFacility ? 20 : 60) * CAP_YEN }]);
  const A = Array(n).fill(false) as boolean[], T = Array(n).fill(false) as boolean[], M = Array(n).fill(false) as boolean[], G = Array(n).fill(false) as boolean[], H = Array(n).fill(false) as boolean[], forcedFee = Array(n).fill(false) as boolean[];
  const D0 = ps.map((p) => p.capacity - 0.24 * +p.proxy - 0.28 * +p.error >= 0 && p.afford);
  let fundDenials = 0, exitDenials = 0, operatorCost = 0, ownerFees = 0, topups = 0;
  let amended = false, proxyWitnesses = 0, guaranteesIssuedBefore = false, pendingActivation: number | null = null;
  const auth: AuthTrace = { proposals: 0, signatures: 0, activations: 0, failedActivations: 0, pendingAtHorizon: false, effective: false };
  const br: BreachTrace = { breaches: 0, detected: 0, pausedWaves: 0, restored: 0, blockedByPause: 0 };
  let breachState: "none" | "undetected" | "paused" = "none";
  const runOff: RunOffStep[] = [];
  let openAtExit: string[] = [];
  const commitWave: Record<string, number> = {};
  const step = (wave: number, event: RunOffStep["event"], id?: string) => { if (reserve.exited || event === "exit") runOff.push({ wave, event, id, liquid: reserve.liquid, outstanding: reserve.outstanding }); };
  const claimRate = (i: number) => (sc.shock && (ps[i].wave === 1 || ps[i].wave === 2) ? 0.65 : 0.1);

  for (let w = 0; w < WAVES; w++) {
    // Sponsor: top-ups and exit (additional capital, not an operating expense).
    if (w >= 1 && (inst.replenish === "all" || (inst.replenish === "first_then_exit" && w === 1))) { reserve = applyReserve(reserve, { kind: "fund", amount: TOPUP }); topups += TOPUP; step(w, "topup"); }
    if (inst.replenish === "first_then_exit" && w === 2) { reserve = applyReserve(reserve, { kind: "sponsor_exit" }); openAtExit = Object.keys(reserve.open); step(w, "exit"); }
    // Expiry after the two-wave live window; claims fall due at expiry and are paid in run-off too.
    for (const [id, cw] of Object.entries(commitWave)) if (w - cw >= 2) {
      const i = +id, claim = ps[i].claimDraw < claimRate(i);
      reserve = applyReserve(reserve, claim ? { kind: "claim", id, amount: ps[i].claimSize } : { kind: "release", id });
      step(w, claim ? "claim" : "release", id);
      delete commitWave[id];
    }
    // Political activation scheduled for this wave.
    if (pendingActivation === w) {
      pendingActivation = null;
      if (runStream(seed, sc, w, STAGE.activation)() < 0.2) auth.failedActivations++;
      else { amended = true; auth.activations++; auth.effective = true; }
    }
    // Contract friction: only with capture, previously issued guarantees and direct-route protection.
    let captured = sc.capture && !pw.protect && guaranteesIssuedBefore;
    let paused = false;
    if (inst.contract && sc.capture && guaranteesIssuedBefore && pw.protect) {
      const r = runStream(seed, sc, w, STAGE.breach);
      if (breachState === "paused") {
        if (runStream(seed, sc, w, STAGE.restore)() < 0.55) { breachState = "none"; br.restored++; } else breachState = "undetected"; // otherwise the breach persists
      }
      if (breachState === "none" && r() < 0.65) { breachState = "undetected"; br.breaches++; }
      if (breachState === "undetected" && runStream(seed, sc, w, STAGE.detect)() < 0.6) { breachState = "paused"; br.detected++; }
      if (breachState === "undetected") captured = true; // the original forced guarantee and fee apply
      if (breachState === "paused") { paused = true; br.pausedWaves++; }
    }

    type Cand = { i: number; day: number; needsG: boolean; forced: boolean; deadline: number; held: boolean };
    const cands: Cand[] = [];
    let holdsLeft = pw.hold ? 12 : 0;
    for (let i = 0; i < n; i++) {
      const p = ps[i];
      if (p.wave !== w) continue;
      let score = p.capacity - (amended ? 0 : 0.24 * +p.proxy) - 0.28 * +p.error;
      const direct = score >= 0 && p.afford;
      let day = 1, deadline = p.deadline, needsG = false, forced = false;
      if (direct) {
        if (p.priority < 0.6 && sc.capture && guaranteesIssuedBefore && pw.protect && paused) { A[i] = true; br.blockedByPause++; continue; } // disputed requirement paused; no alternative inventory
        if (captured && p.priority < 0.6) { needsG = true; forced = true; }
        A[i] = true;
      } else {
        if (!p.reachable || !p.afford) continue;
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
          if (best && best.cost > 0) { score += 0.12 * best.a + 0.08 * best.b; delay += best.cost; }
        }
        const atDecision = score - drift * delay + p.disturb;
        day = delay;
        if (atDecision >= 0) A[i] = true;
        else if (pw.guarantee && atDecision >= -0.35) { needsG = true; A[i] = true; }
        else continue;
      }
      const eligibleHold = holdsLeft > 0 && !direct && day > deadline && day <= deadline + 6;
      const held = eligibleHold && p.honor < 0.9;
      if (eligibleHold) { holdsLeft--; operatorCost += 8000 + 0.5 * 3500; }
      if (held) deadline += 6;
      if (day <= deadline) { T[i] = true; cands.push({ i, day, needsG, forced, deadline, held }); }
    }
    cands.sort((x, y) => (+y.held - +x.held) || (x.day - y.day) || (ps[x.i].priority - ps[y.i].priority));
    let units = K;
    const freed: number[] = []; // delayed release: day from which a failed held slot is usable
    let issuedThisWave = false;
    for (const c of cands) {
      let slot: "unit" | "freed" | null = null;
      if (c.held) { if (units <= 0) break; units--; slot = "unit"; }
      else if (units > 0) slot = "unit";
      else { const k = freed.findIndex((d) => d <= c.deadline); if (k >= 0) { freed.splice(k, 1); slot = "freed"; } }
      if (!slot) { if (inst.release === "delayed") continue; break; }
      let ok = true;
      if (c.needsG) {
        if (!pw.guarantee && !c.forced) ok = false;
        else {
          const ad = admissible(reserve, CAP_YEN);
          reserve = applyReserve(reserve, { kind: "commit", id: String(c.i), cap: CAP_YEN });
          if (ad !== "ok") { if (ad === "sponsor_exit") exitDenials++; else fundDenials++; ok = false; }
          else {
            commitWave[String(c.i)] = w; G[c.i] = true; issuedThisWave = true; operatorCost += 0.5 * 3500;
            if (c.forced && D0[c.i]) { ownerFees += 12_000; forcedFee[c.i] = true; }
          }
        }
      }
      if (!ok) {
        if (c.held) { if (inst.release === "immediate") units++; else if (inst.release === "delayed") freed.push(c.day); }
        else if (slot === "freed") freed.push(c.day);
        continue;
      }
      M[c.i] = true; H[c.i] = c.held && c.day > ps[c.i].deadline;
      if (!c.held && slot === "unit") units--;
    }
    if (issuedThisWave) guaranteesIssuedBefore = true;
    // Rule amendment: ideal = effective next wave; political friction = the §9 gate chain.
    if (pw.amend && !amended && pendingActivation === null && proxyWitnesses >= 5) {
      if (!inst.political) { amended = true; auth.proposals++; auth.signatures++; auth.activations++; auth.effective = true; }
      else {
        auth.proposals++;
        const r = runStream(seed, sc, w, STAGE.vote);
        const affected = proxyWitnesses;
        let votes = 0, yes = 0;
        for (let k = 0; k < affected; k++) if (r() < 0.75) { votes++; if (r() < 0.75) yes++; }
        const a = runStream(seed, sc, w, STAGE.assent);
        const passed = votes >= Math.max(3, affected / 2) && yes > votes / 2;
        const owner = a() < 0.65, issuer = a() < 0.8;
        if (passed && owner && issuer) { auth.signatures++; pendingActivation = w + (a() < 0.5 ? 1 : 2); }
      }
    }
    if (pw.platform) operatorCost += 120_000;
  }
  for (const id of Object.keys(commitWave)) {
    const i = +id;
    if (ps[i].claimDraw < claimRate(i)) { reserve = applyReserve(reserve, { kind: "claim", id, amount: ps[i].claimSize }); step(WAVES, "claim", id); }
    else { reserve = applyReserve(reserve, { kind: "release", id }); step(WAVES, "release", id); }
  }
  auth.pendingAtHorizon = pendingActivation !== null;
  operatorCost += reserve.paidClaims;

  // Continuity: invented hazards (§8), independent draws; thin margin = < ¥15,000 after modeled fee.
  const mr = stream(seed, 0, STAGE.margin);
  const margin = ps.map(() => Math.floor(mr() * 60_001));
  const R30 = Array(n).fill(false) as boolean[], R90 = Array(n).fill(false) as boolean[];
  let exits30 = 0, exits90 = 0;
  const cont = Array.from({ length: WAVES }, (_, w) => stream(seed, w, STAGE.continuity));
  for (let i = 0; i < n; i++) {
    const cr = cont[ps[i].wave];
    const u30 = cr(), u90 = cr(); // drawn for everyone in population order, so arms stay paired
    if (!M[i]) continue;
    const thin = +(margin[i] - (forcedFee[i] ? 12_000 : 0) < 15_000), shock = +(sc.shock && (ps[i].wave === 1 || ps[i].wave === 2));
    if (u30 < 0.035 + 0.12 * thin + 0.08 * shock) { exits30++; continue; }
    R30[i] = true;
    if (u90 < 0.045 + 0.15 * thin + 0.12 * shock) { exits90++; continue; }
    R90[i] = true;
  }
  return {
    arm, profile, approvals: A.filter(Boolean).length, timely: T.filter(Boolean).length, moveIns: M.filter(Boolean).length,
    retained30: R30.filter(Boolean).length, retained90: R90.filter(Boolean).length, lapsedApprovals: A.filter((a, i) => a && !T[i]).length,
    exits30, exits90, recovered: H.filter(Boolean).length, guarantees: G.filter(Boolean).length, oldDirectG: G.filter((g, i) => g && D0[i]).length,
    fundDenials, exitDenials, ownerFees, operatorCost, paidClaims: reserve.paidClaims, runOffClaims: reserve.runOffClaims, topups, minHeadroom: reserve.minHeadroom,
    auth, breach: br, runOff, openAtExit, reserve, M, R90, A, T, G, reachable: ps.map((p) => p.reachable),
  };
}

/**
 * Run-off as a state transition (§9): after the sponsor exits, no new guarantee is issued; every
 * commitment open at exit ends in a paid claim or a release (none is dropped); closing liquid cash =
 * opening + top-ups − paid claims; unexpired caps stay reserved until then.
 */
export function runOffCheck(r: Arm2Result, opening: number) {
  const problems: string[] = [];
  if (r.profile === "sponsor_exit") {
    const exitIdx = r.runOff.findIndex((s) => s.event === "exit");
    const after = r.runOff.slice(exitIdx + 1);
    const settled = new Set(after.filter((s) => s.event === "claim" || s.event === "release").map((s) => s.id));
    for (const id of r.openAtExit) if (!settled.has(id)) problems.push(`dropped_obligation:${id}`);
    if (r.reserve.committedGross / CAP_YEN !== r.guarantees) problems.push("commitment_count_mismatch");
    if (Object.keys(r.reserve.open).length) problems.push("obligation_left_open");
  }
  if (r.reserve.liquid !== opening + r.topups - r.paidClaims) problems.push("cash_identity");
  if (r.minHeadroom < 0) problems.push("overcommitted");
  return problems;
}

export type Panel2Row = {
  profile: Profile; arm: Arm2; runs: number; approvals: number; timely: number; moveIns: number; retained30: number; retained90: number; lapsedApprovals: number; exits: number; recovered: number;
  net: number; net90: number; netScarce: number; netCapture: number; negative: number; guarantees: number; oldDirectG: number; fundDenials: number; exitDenials: number; ownerFees: number; operatorCost: number;
  gainsUnreachable: number; lossesUnreachable: number; noEffectiveAmendment: number; proposalsNoSignature: number; signatureNoActivation: number;
};

/** The second panel: profiles × arms × 32 scenarios × seeds, paired against the ordinary arm of the same profile. */
export function secondPanel(seeds = [0, 1, 2, 3, 4, 5, 6, 7], profiles: readonly Profile[] = PROFILES) {
  const rows: Panel2Row[] = [];
  const violations: string[] = [];
  let regressionChecked = 0, regressionMismatches = 0, staffedIdentical = true, records = 0;
  const pops = new Map(seeds.map((s) => [s, population(s)]));
  for (const profile of profiles) {
    const acc = new Map<Arm2, Panel2Row & { scarceRuns: number; captureRuns: number }>();
    for (const a of ARMS2) acc.set(a, { profile, arm: a, runs: 0, approvals: 0, timely: 0, moveIns: 0, retained30: 0, retained90: 0, lapsedApprovals: 0, exits: 0, recovered: 0, net: 0, net90: 0, netScarce: 0, netCapture: 0, negative: 0, guarantees: 0, oldDirectG: 0, fundDenials: 0, exitDenials: 0, ownerFees: 0, operatorCost: 0, gainsUnreachable: 0, lossesUnreachable: 0, noEffectiveAmendment: 0, proposalsNoSignature: 0, signatureNoActivation: 0, scarceRuns: 0, captureRuns: 0 });
    for (const seed of seeds) {
      const ps = pops.get(seed)!;
      for (const sc of scenarios()) {
        const res = Object.fromEntries(ARMS2.map((a) => [a, runArm2(a, profile, sc, seed, ps)])) as Record<Arm2, Arm2Result>;
        const base = res.ordinary;
        for (const a of ARMS2) {
          const r = res[a], s = acc.get(a)!;
          records++;
          const pr = paired(r.M, base.M), p90 = paired(r.R90, base.R90);
          for (let i = 0; i < r.M.length; i++) {
            if (r.M[i] && !r.T[i]) violations.push(`${profile}/${a}:M>T`);
            if (r.T[i] && !r.A[i]) violations.push(`${profile}/${a}:T>A`);
            if (r.G[i] && !r.M[i]) violations.push(`${profile}/${a}:G>M`);
            if (r.R90[i] && !r.M[i]) violations.push(`${profile}/${a}:R90>M`);
            if (!r.reachable[i]) { if (r.M[i] && !base.M[i]) s.gainsUnreachable++; if (!r.M[i] && base.M[i]) s.lossesUnreachable++; }
          }
          for (const p of runOffCheck(r, (sc.smallFacility ? 20 : 60) * CAP_YEN)) violations.push(`${profile}/${a}:${p}`);
          if (r.moveIns > WAVES * (sc.scarce ? 55 : 125)) violations.push(`${profile}/${a}:inventory`);
          s.runs++; s.approvals += r.approvals; s.timely += r.timely; s.moveIns += r.moveIns; s.retained30 += r.retained30; s.retained90 += r.retained90;
          s.lapsedApprovals += r.lapsedApprovals; s.exits += r.exits30 + r.exits90; s.recovered += r.recovered; s.net += pr.net; s.net90 += p90.net; s.negative += pr.net < 0 ? 1 : 0;
          if (sc.scarce) { s.netScarce += pr.net; s.scarceRuns++; }
          if (sc.capture) { s.netCapture += pr.net; s.captureRuns++; }
          s.guarantees += r.guarantees; s.oldDirectG += r.oldDirectG; s.fundDenials += r.fundDenials; s.exitDenials += r.exitDenials; s.ownerFees += r.ownerFees; s.operatorCost += r.operatorCost;
          if (POWERS2[a].amend && !r.auth.effective) { s.noEffectiveAmendment++; if (r.auth.proposals && !r.auth.signatures) s.proposalsNoSignature++; if (r.auth.signatures) s.signatureNoActivation++; }
          // Exact regression: under the ideal profile, arms shared with the first panel reproduce it record for record.
          const a1 = SAME_AS_PANEL1[a];
          if (profile === "ideal" && a1) {
            regressionChecked++;
            const o = runArm(a1, sc, ps);
            if (o.moveIns !== r.moveIns || o.approvals !== r.approvals || o.timely !== r.timely || o.guarantees !== r.guarantees || o.M.some((m, i) => m !== r.M[i])) regressionMismatches++;
          }
        }
        if (res.full.M.some((m, i) => m !== res.staffed.M[i]) || res.full.R90.some((m, i) => m !== res.staffed.R90[i])) staffedIdentical = false;
      }
    }
    for (const s of acc.values()) {
      const k = s.runs || 1;
      const { scarceRuns, captureRuns, ...row } = s;
      rows.push({ ...row, approvals: s.approvals / k, timely: s.timely / k, moveIns: s.moveIns / k, retained30: s.retained30 / k, retained90: s.retained90 / k, lapsedApprovals: s.lapsedApprovals / k,
        exits: s.exits / k, recovered: s.recovered / k, net: s.net / k, net90: s.net90 / k, netScarce: s.netScarce / (scarceRuns || 1), netCapture: s.netCapture / (captureRuns || 1),
        guarantees: s.guarantees / k, oldDirectG: s.oldDirectG / k, fundDenials: s.fundDenials / k, exitDenials: s.exitDenials / k, ownerFees: s.ownerFees / k, operatorCost: s.operatorCost / k,
        gainsUnreachable: s.gainsUnreachable / k, lossesUnreachable: s.lossesUnreachable / k });
    }
  }
  return { rows, violations: [...new Set(violations)], regression: { checked: regressionChecked, mismatches: regressionMismatches }, staffedIdentical, records, seeds, conditionsPerProfile: seeds.length * 32 };
}

/**
 * Separates CSCS mechanisms from human support within one profile: the platform effect is full − staffed
 * (zero access difference by construction; only cost differs); each mechanism effect is full − (full
 * without it); human casework reaches only reachable people, so gains among people unreachable for
 * casework are reported apart, and the ordinary arm already includes review.
 */
export function decomposition(rows: Panel2Row[], profile: Profile) {
  const g = (a: Arm2) => rows.find((r) => r.profile === profile && r.arm === a)!;
  const full = g("full");
  return {
    platform: { access: full.moveIns - g("staffed").moveIns, cost: full.operatorCost - g("staffed").operatorCost },
    hold: full.moveIns - g("no_hold").moveIns, guarantee: full.moveIns - g("no_guarantee").moveIns, amendment: full.moveIns - g("no_amend").moveIns,
    ruleOnly: g("rule_only").net, temporalAdvice: g("hybrid").moveIns - full.moveIns,
    unreachable: { gains: full.gainsUnreachable, losses: full.lossesUnreachable },
  };
}

export const PANEL2_BOOK: Partial<Record<Profile, { moveIns?: number; net: number; netScarce?: number; net90?: number; negative?: number }>> = {
  joint_stress: { moveIns: 242.04, net: 19.47, netScarce: -8.32, net90: 15.39, negative: 92 },
  joint_replenishment: { moveIns: 248.13, net: 25.57, netScarce: -6.36, net90: 20.22, negative: 83 },
  sponsor_exit: { moveIns: 225.96, net: 3.4, netScarce: -14.86, net90: 2.54, negative: 130 },
  ideal: { net: 41.14 },
};
export { ARMS1 };
