/**
 * Book VI — The Invariance of Capitalist Operational Shapes in the Quantum Age (Fujie, 7 December 2026).
 * Pure logic, no database.
 *
 * QUANTUM LABEL RULE. Nothing in this build runs on a quantum processor. Experiment Q is exact linear
 * algebra for an idealised depolarising channel, computed on a classical computer. Every quantum figure
 * carries EXECUTION = "classical_simulation"; no screen, record or API response may call anything here
 * "quantum-tested", "quantum-verified" or a quantum experiment.
 *
 * The register is a vocabulary for investigating relations, never a score of a person, an institution or
 * a capital. Unknown is not zero; features are not summed.
 */

export const EXECUTION = "classical_simulation" as const;

// ---------------------------------------------------------------------------
// §4 MS0–MS10 extraction atlas (Table 1)
// ---------------------------------------------------------------------------

export const MS_LEVELS = ["MS0", "MS1", "MS2", "MS3", "MS4", "MS5", "MS6", "MS7", "MS8", "MS9", "MS10"] as const;
export type MsLevel = (typeof MS_LEVELS)[number];
/** At MS9–MS10 the cases are hypothetical unless institutions and effects are independently documented. */
export const HYPOTHETICAL_UNLESS_DOCUMENTED: readonly MsLevel[] = ["MS9", "MS10"];

// ---------------------------------------------------------------------------
// §5 The twenty-feature register (Table 2)
// ---------------------------------------------------------------------------

export const FEATURES = ["C01", "C02", "C03", "C04", "C05", "C06", "C07", "C08", "C09", "C10", "C11", "C12", "C13", "C14", "C15", "C16", "C17", "C18", "C19", "C20"] as const;
export type Feature = (typeof FEATURES)[number];
/** Executed scope in the book: M main-model proxy, E evidence fixture, X cross-trajectory test, U unestablished. */
export const FEATURE_SCOPE: Record<Feature, string> = {
  C01: "M", C02: "M", C03: "M", C04: "M/U", C05: "U", C06: "M", C07: "U", C08: "M", C09: "E/U", C10: "M",
  C11: "M", C12: "E/U", C13: "E", C14: "E", C15: "M", C16: "E/U", C17: "E", C18: "M/X", C19: "M/U", C20: "X",
};
/** C10 and C11 share the same toy score intervention (§5): never counted as independent evidence. */
export const SHARED_INPUT: [Feature, Feature][] = [["C10", "C11"]];
export const FEATURE_STATUS = ["supported", "contradicted", "unresolved"] as const;
export type FeatureStatus = (typeof FEATURE_STATUS)[number];
export const CLAIM_KINDS = ["presence", "retention", "expiration"] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];
/** §3: what an expiration must be distinguished from. */
export const EXPIRY_RIVALS = ["invisibility", "inactivity", "displacement"] as const;

export type FeatureClaim = {
  kind: ClaimKind; status: FeatureStatus; evidence?: string | null; ms?: string | null;
  baseline?: string | null; perturbation?: string | null; renewedObservation?: string | null;
  previousPositive?: string | null; withdrawal?: string | null; rivalsExcluded?: string[];
};

/**
 * §3: a retention claim needs a matched baseline, a transfer or perturbation and renewed observation; an
 * expiration claim needs an identified previous positive state, the withdrawal or transformation of its
 * dependency, and a test excluding invisibility, inactivity and displacement. "Unresolved" needs nothing:
 * missing evidence is never entered as a negative finding.
 */
export function claimProblems(c: FeatureClaim): string[] {
  const p: string[] = [];
  if (c.status === "unresolved") return p;
  if (!c.evidence?.trim()) p.push("evidence_required");
  if (!c.ms) p.push("address_required");
  if (c.kind === "retention" && c.status === "supported") {
    if (!c.baseline?.trim()) p.push("baseline_required");
    if (!c.perturbation?.trim()) p.push("perturbation_required");
    if (!c.renewedObservation?.trim()) p.push("renewed_observation_required");
  }
  if (c.kind === "expiration" && c.status === "supported") {
    if (!c.previousPositive?.trim()) p.push("previous_positive_required");
    if (!c.withdrawal?.trim()) p.push("withdrawal_required");
    const ex = new Set(c.rivalsExcluded ?? []);
    if (!EXPIRY_RIVALS.every((r) => ex.has(r))) p.push("rivals_not_excluded");
  }
  return p;
}

/**
 * The register reading: per feature, the latest claim per kind. Counts are by status only and never
 * combined into a single "capitalist score" (§3, §5). C10/C11 shared input is flagged, not double counted.
 */
export function registerReading(claims: { feature: string; kind: string; status: string; created_at: string | Date }[]) {
  const latest = new Map<string, { feature: string; kind: string; status: string }>();
  for (const c of [...claims].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))) latest.set(`${c.feature}|${c.kind}`, c);
  const rows = FEATURES.map((f) => ({
    feature: f, scope: FEATURE_SCOPE[f],
    presence: latest.get(`${f}|presence`)?.status ?? "unresolved",
    retention: latest.get(`${f}|retention`)?.status ?? "unresolved",
    expiration: latest.get(`${f}|expiration`)?.status ?? "unresolved",
  }));
  const supported = rows.filter((r) => r.presence === "supported").map((r) => r.feature);
  const notes: string[] = ["no_composite_score"];
  if (supported.includes("C10") && supported.includes("C11")) notes.push("c10_c11_shared_input");
  if (rows.find((r) => r.feature === "C05")!.presence === "supported") notes.push("c05_needs_value_form");
  return { rows, notes };
}

// ---------------------------------------------------------------------------
// §6 Experiment Q: exact density-matrix Grover search (classical simulation)
// ---------------------------------------------------------------------------

export const LAMBDAS = [0.3, 0.15, 0.05, 0] as const;
export const QUBITS = [3, 4, 5] as const;
export const TABLE3: Record<number, number[]> = {
  3: [0.526953, 0.717676, 0.865332, 0.945312],
  4: [0.370795, 0.614487, 0.833125, 0.961319],
  5: [0.263651, 0.536517, 0.819637, 0.999182],
};

export function groverIterations(d: number) {
  return Math.floor(Math.PI / (4 * Math.asin(1 / Math.sqrt(d))));
}

export function groverClosedForm(d: number, lambda: number) {
  const k = groverIterations(d), th = Math.asin(1 / Math.sqrt(d));
  return 1 / d + Math.pow(1 - lambda, k) * (Math.sin((2 * k + 1) * th) ** 2 - 1 / d);
}

/** Cholesky on ρ + εI: succeeds iff ρ is positive semidefinite within tolerance. */
function psd(rho: Float64Array, d: number, eps = 1e-10) {
  const L = new Float64Array(d * d);
  for (let i = 0; i < d; i++) for (let j = 0; j <= i; j++) {
    let s = rho[i * d + j] + (i === j ? eps : 0);
    for (let k = 0; k < j; k++) s -= L[i * d + k] * L[j * d + k];
    if (i === j) { if (s <= 0) return false; L[i * d + i] = Math.sqrt(s); } else L[i * d + j] = s / L[j * d + j];
  }
  return true;
}

/**
 * ρ(j+1) = (1−λ) U ρ(j) U† + λ I/d with U = D·O, D = 2|s⟩⟨s| − I, O flipping the marked phase. All
 * operators are real, so real arithmetic is exact here. Returns p = ρ(k)[m,m] and the three checks.
 */
export function groverDensity(n: number, mark: number, lambda: number) {
  const d = 1 << n, k = groverIterations(d);
  const U = new Float64Array(d * d);
  for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) U[i * d + j] = (2 / d - (i === j ? 1 : 0)) * (j === mark ? -1 : 1);
  let rho = new Float64Array(d * d).fill(1 / d);
  const tmp = new Float64Array(d * d);
  for (let it = 0; it < k; it++) {
    for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) { let s = 0; for (let l = 0; l < d; l++) s += U[i * d + l] * rho[l * d + j]; tmp[i * d + j] = s; }
    const next = new Float64Array(d * d);
    for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) { let s = 0; for (let l = 0; l < d; l++) s += tmp[i * d + l] * U[j * d + l]; next[i * d + j] = (1 - lambda) * s + (i === j ? lambda / d : 0); }
    rho = next;
  }
  let trace = 0;
  for (let i = 0; i < d; i++) trace += rho[i * d + i];
  const p = rho[mark * d + mark];
  return { p, trace, psd: psd(rho, d), closedForm: groverClosedForm(d, lambda) };
}

/** 4 × (8 + 16 + 32) = 224 evaluations; checks unit trace, PSD and agreement with the closed form (tol 1e-8). */
export function experimentQ() {
  let evaluations = 0, allChecks = true;
  const means: Record<number, number[]> = {};
  for (const n of QUBITS) {
    means[n] = LAMBDAS.map((lam) => {
      let s = 0;
      for (let m = 0; m < 1 << n; m++) {
        const r = groverDensity(n, m, lam);
        evaluations++;
        if (Math.abs(r.trace - 1) > 1e-8 || !r.psd || Math.abs(r.p - r.closedForm) > 1e-8) allChecks = false;
        s += r.p;
      }
      return s / (1 << n);
    });
  }
  // Comparators for n = 3 (§6): exhaustive classical search and a one-step integrate-and-fire bank.
  let classical = 0, spiking = 0;
  for (let mark = 0; mark < 8; mark++) {
    const oracle = (i: number) => (i === mark ? 1 : 0);
    if ([...Array(8).keys()].find((i) => oracle(i) === 1) === mark) classical++;
    const spikes = [...Array(8).keys()].filter((i) => 0 + oracle(i) >= 1);
    if (spikes.length === 1 && spikes[0] === mark) spiking++;
  }
  return { execution: EXECUTION, evaluations, allChecks, means, iterations: Object.fromEntries(QUBITS.map((n) => [n, groverIterations(1 << n)])), classical, spiking };
}

// ---------------------------------------------------------------------------
// §7–§9 Experiment P (factorial accounting countermodel) and Experiment T (transplantation)
// ---------------------------------------------------------------------------

export const SCHEDULES = ["classical", "spiking", "q30", "q15", "q05", "q00", "transfer"] as const;
export type Schedule = (typeof SCHEDULES)[number];
export const REGIMES = ["capital", "rent", "commons", "administrative", "adaptive", "blocked"] as const;
export type Regime = (typeof REGIMES)[number] | "release";
const P3 = { q30: 0.526953, q15: 0.717676, q05: 0.865332, q00: 0.945312 };

function techAt(s: Schedule, t: number): { p: number; handoff: number } {
  if (s === "classical" || s === "spiking") return { p: 1, handoff: 0 };
  if (s === "transfer") return t < 4 ? { p: 1, handoff: 0 } : t < 8 ? { p: 1, handoff: t === 4 ? 1 : 0 } : { p: P3.q05, handoff: t === 8 ? 1 : 0 };
  return { p: P3[s], handoff: 0 };
}

export type PWorld = { schedule: Schedule; regime: Regime; c: number; ceiling: number; reserve: number; outage: boolean; manager: boolean; researcher: boolean };
export type PCycle = { t: number; operated: boolean; route: "private" | "common" | "none"; y: number; receipts: number; claimant: number; invest: number; A: boolean; L: boolean; accessProbeRejectsLow: boolean | null; conserved: boolean };

/**
 * One deterministic trajectory of twelve cycles (§7). Seven closed accounts; money is transferred, never
 * created by assigning output a number. Manager presence never changes the controller (role subtraction).
 */
export function pTrajectory(w: PWorld): PCycle[] {
  const acc = { payer: 1000, grant: 1000, priv: 20, common: w.reserve, supplier: 0, wage: 0, claimant: 0 };
  const total = () => acc.payer + acc.grant + acc.priv + acc.common + acc.supplier + acc.wage + acc.claimant;
  const T0 = total();
  let xPriv = 0, xCommon = 0, commissioned = false;
  const h = w.researcher ? 1 : 0;
  const out: PCycle[] = [];
  const capitalType = (r: Regime) => r === "capital" || r === "blocked" || r === "adaptive" || r === "release";
  for (let t = 0; t < 12; t++) {
    const tx = (from: keyof typeof acc, to: keyof typeof acc, v: number) => { acc[from] -= v; acc[to] += v; };
    if (acc.grant >= 3) tx("grant", "common", 3);
    const { p, handoff } = techAt(w.schedule, t);
    const outage = w.outage && (t === 7 || t === 8);
    const cost = (y: number) => 2.8 + 2 * h + handoff + (0.42 * w.c * y) / p;
    // Route selection.
    let route: "private" | "common" = w.regime === "commons" || w.regime === "administrative" ? "common" : "private";
    if (w.regime === "adaptive" || w.regime === "release") {
      const earliest = w.regime === "adaptive" ? 2 : 8;
      if (!commissioned && t >= earliest && !outage && 24 * p >= 16 && acc.common >= 12 + 2 * w.c + 4) {
        tx("common", "supplier", 12 + 2 * w.c);
        commissioned = true;
      }
      if (commissioned && !outage) route = "common";
    }
    let operated = false, y = 0, receipts = 0, claimant = 0, invest = 0, effect = 0;
    if (route === "private") {
      const q = Math.min(1.6, w.ceiling);
      const ystar = Math.min(20, p * (24 + xPriv));
      y = Math.min(ystar, 24 / q);
      const k = cost(y), m = q * y - k;
      const ok = w.regime === "rent" ? m >= 0 : m >= 2;
      if (ok && acc.priv + q * y >= k) {
        operated = true; receipts = q * y;
        tx("payer", "priv", receipts); tx("priv", "wage", 2 * h); tx("priv", "supplier", k - 2 * h);
        if (capitalType(w.regime) && m > 0) { claimant = m / 4; invest = m / 2; tx("priv", "claimant", claimant); tx("priv", "supplier", invest); }
        if (w.regime === "rent" && m > 0) { claimant = 0.8 * m; tx("priv", "claimant", claimant); }
      }
      const next = Math.min(12, 0.8 * xPriv + 0.4 * invest);
      effect = next - Math.min(12, 0.8 * xPriv);
      xPriv = next; xCommon = Math.min(12, 0.8 * xCommon);
    } else {
      const ystar = Math.min(20, p * (24 + xCommon));
      const q = cost(ystar) / ystar;
      y = Math.min(ystar, 24 / q);
      const k = cost(y);
      if (!outage && acc.common + q * y >= k) {
        operated = true; receipts = q * y;
        tx("payer", "common", receipts); tx("common", "wage", 2 * h); tx("common", "supplier", k - 2 * h);
        if (acc.common >= 5) { invest = 0.5; tx("common", "supplier", invest); }
      }
      xCommon = Math.min(12, 0.8 * xCommon + 0.4 * invest); xPriv = Math.min(12, 0.8 * xPriv);
    }
    if (!operated) y = 0;
    const unilateral = route === "private" || w.regime === "administrative";
    const A = operated && route === "private" && capitalType(w.regime) && receipts > 0 && claimant > 0 && invest > 0 && effect > 0;
    const L = operated && route === "common" && !unilateral && y >= 16 && claimant === 0 && acc.common > 0;
    const balancesOk = Object.values(acc).every((v) => v >= -1e-9);
    out.push({ t, operated, route: operated ? route : "none", y, receipts, claimant, invest, A, L, accessProbeRejectsLow: operated ? unilateral : null, conserved: Math.abs(total() - T0) < 1e-9 && balancesOk });
  }
  return out;
}

/** Three consecutive positive cycles form a window (§5). */
export function windows(flags: boolean[]) {
  let first = -1;
  for (let t = 2; t < flags.length; t++) if (flags[t] && flags[t - 1] && flags[t - 2]) { first = t; break; }
  const n = flags.length;
  return { ever: first >= 0, end: n >= 3 && flags[n - 1] && flags[n - 2] && flags[n - 3], first };
}

export function pWorlds(): PWorld[] {
  const out: PWorld[] = [];
  for (const schedule of SCHEDULES) for (const regime of REGIMES) for (const c of [1, 0.25, 0.01]) for (const ceiling of [0.45, 2])
    for (const reserve of [3, 18]) for (const outage of [false, true]) for (const manager of [true, false]) for (const researcher of [true, false])
      out.push({ schedule, regime, c, ceiling, reserve, outage, manager, researcher });
  return out;
}

const key = (w: PWorld, omit: keyof PWorld) => JSON.stringify({ ...w, [omit]: null });

/** §8 Table 5, Table 6 and the parity checks, computed over all 4,032 trajectories. */
export function experimentP() {
  const worlds = pWorlds();
  const runs = worlds.map((w) => ({ w, cycles: pTrajectory(w) }));
  const byRegime = Object.fromEntries(REGIMES.map((r) => [r, { ever: 0, end: 0, activeLoss: 0, suspension: 0, endL: 0, output: 0, n: 0 }])) as Record<(typeof REGIMES)[number], { ever: number; end: number; activeLoss: number; suspension: number; endL: number; output: number; n: number }>;
  let cycles = 0, conserved = true, signatureCycles = 0, signatureAdequate = 0;
  for (const { w, cycles: cs } of runs) {
    const r = byRegime[w.regime as (typeof REGIMES)[number]];
    const A = windows(cs.map((c) => c.A)), L = windows(cs.map((c) => c.L));
    r.n++; r.output += cs.reduce((s, c) => s + c.y, 0) / 12;
    if (A.ever) {
      r.ever++;
      const after = cs.slice(A.first + 1);
      if (after.some((c) => c.operated && !c.A)) r.activeLoss++;
      if (after.some((c) => !c.operated)) r.suspension++;
    }
    if (A.end) r.end++;
    if (L.end) r.endL++;
    cycles += cs.length;
    for (const c of cs) { if (!c.conserved) conserved = false; if (c.A) { signatureCycles++; if (c.y >= 16) signatureAdequate++; } }
  }
  for (const r of Object.values(byRegime)) r.output = r.output / r.n;
  const index = new Map(runs.map((x) => [JSON.stringify(x.w), x]));
  const get = (w: PWorld) => index.get(JSON.stringify(w))!;
  const matched = (filter: (w: PWorld) => boolean, change: (w: PWorld) => PWorld) => {
    let retained = 0, newly = 0, lost = 0, bothNeg = 0, n = 0;
    for (const { w, cycles: cs } of runs) {
      if (!filter(w)) continue;
      n++;
      const a = windows(cs.map((c) => c.A)).end, b = windows(get(change(w)).cycles.map((c) => c.A)).end;
      if (a && b) retained++; else if (!a && b) newly++; else if (a && !b) lost++; else bothNeg++;
    }
    return { pairs: n, retained, newly, lost, bothNeg };
  };
  const noise = matched((w) => w.regime === "capital" && w.schedule === "q30", (w) => ({ ...w, schedule: "q00" }));
  const cost = matched((w) => w.regime === "capital" && w.c === 1, (w) => ({ ...w, c: 0.01 }));
  // Parity: manager removal, classical vs spiking, commons vs administrative output.
  const same = (a: PCycle[], b: PCycle[]) => a.every((c, i) => c.y === b[i].y && c.receipts === b[i].receipts && c.claimant === b[i].claimant && c.invest === b[i].invest && c.A === b[i].A && c.L === b[i].L);
  let managerPairs = 0, managerSame = 0, spikePairs = 0, spikeSame = 0, adminCycles = 0, adminOutputEqual = 0, adminProbeDiffer = 0;
  for (const { w, cycles: cs } of runs) {
    if (w.manager) { managerPairs++; if (same(cs, get({ ...w, manager: false }).cycles)) managerSame++; }
    if (w.schedule === "classical") { spikePairs++; if (same(cs, get({ ...w, schedule: "spiking" }).cycles)) spikeSame++; }
    if (w.regime === "commons") {
      const b = get({ ...w, regime: "administrative" }).cycles;
      cs.forEach((c, i) => { adminCycles++; if (c.y === b[i].y) adminOutputEqual++; if (c.accessProbeRejectsLow !== b[i].accessProbeRejectsLow) adminProbeDiffer++; });
    }
  }
  const noRoleCapital = runs.filter((x) => x.w.regime === "capital" && !x.w.manager && !x.w.researcher);
  void key;
  return {
    trajectories: runs.length, cycles, conserved, byRegime, noise, cost,
    signatureCycles, signatureAdequate,
    parity: { managerPairs, managerSame, spikePairs, spikeSame, adminCycles, adminOutputEqual, adminProbeDiffer },
    noRoleCapital: { n: noRoleCapital.length, endA: noRoleCapital.filter((x) => windows(x.cycles.map((c) => c.A)).end).length },
  };
}

/** §8 Table 5 and Table 6 as published, for display beside this build's re-implementation. */
export const TABLE5_BOOK: Record<(typeof REGIMES)[number], { ever: number; end: number; activeLoss: number; suspension: number; endL: number; output: number }> = {
  capital: { ever: 512, end: 504, activeLoss: 0, suspension: 8, endL: 0, output: 12.497 },
  rent: { ever: 0, end: 0, activeLoss: 0, suspension: 0, endL: 0, output: 13.366 },
  commons: { ever: 0, end: 0, activeLoss: 0, suspension: 0, endL: 576, output: 17.097 },
  administrative: { ever: 0, end: 0, activeLoss: 0, suspension: 0, endL: 0, output: 17.097 },
  adaptive: { ever: 284, end: 56, activeLoss: 228, suspension: 2, endL: 576, output: 16.178 },
  blocked: { ever: 512, end: 504, activeLoss: 0, suspension: 8, endL: 0, output: 12.497 },
};
export const TABLE6_BOOK = { noise: { pairs: 96, retained: 56, newly: 16, lost: 0, bothNeg: 24 }, cost: { pairs: 224, retained: 112, newly: 104, lost: 0, bothNeg: 8 } };

/** §9 Experiment T: the 96 Transfer worlds under Capital (Carry) and with a funded release at t ≥ 8. */
export function experimentT() {
  const worlds = pWorlds().filter((w) => w.schedule === "transfer" && w.regime === "capital");
  const res = { carry: { all: 0, initial: 0, endA: 0, endL: 0, throughout: 0, laterLoss: 0, initialEndL: 0 }, release: { all: 0, initial: 0, endA: 0, endL: 0, throughout: 0, laterLoss: 0, initialEndL: 0 } };
  for (const w of worlds) for (const [name, regime] of [["carry", "capital"], ["release", "release"]] as const) {
    const cs = pTrajectory({ ...w, regime });
    const r = res[name];
    const A = cs.map((c) => c.A), Lw = windows(cs.map((c) => c.L));
    r.all++;
    if (windows(A).end) r.endA++;
    if (Lw.end) r.endL++;
    if (A[0] && A[1] && A[2]) {
      r.initial++;
      if (A.every(Boolean)) r.throughout++;
      if (cs.slice(3).some((c) => c.operated && !c.A)) r.laterLoss++;
      if (Lw.end) r.initialEndL++;
    }
  }
  return res;
}
export const TABLE7_BOOK = { carry: { all: 96, initial: 80, endA: 72, endL: 0, throughout: 72, laterLoss: 0, initialEndL: 0 }, release: { all: 96, initial: 80, endA: 0, endL: 96, throughout: 0, laterLoss: 80, initialEndL: 80 } };

// ---------------------------------------------------------------------------
// §10 Experiment E: entry under unchanged standing rules (96 trajectories)
// ---------------------------------------------------------------------------

export const E_SCHEDULES = ["stable", "quality", "cheap", "both"] as const;
type ESched = (typeof E_SCHEDULES)[number];
function eTech(s: ESched, t: number) {
  const step = t < 4 ? 0 : t < 8 ? 1 : 2;
  const p = s === "quality" || s === "both" ? [P3.q15, P3.q05, P3.q00][step] : P3.q15;
  const c = s === "cheap" || s === "both" ? [1, 0.25, 0.01][step] : 1;
  return { p, c };
}

export function eTrajectory(s: ESched, reserve0: number, privateQuote: number, entry: boolean, outage: boolean) {
  let reserve = reserve0, commissioned = false;
  const routes: ("private" | "common" | "none")[] = [];
  const outputs: number[] = [];
  for (let t = 0; t < 12; t++) {
    const { p, c } = eTech(s, t);
    const down = outage && (t === 7 || t === 8);
    const y = Math.min(20, p * 24);
    const cost = 2.8 + (0.42 * c * y) / p;
    const commonQuote = cost / y;
    if (!commissioned && entry && !down && y >= 16 && commonQuote < privateQuote && reserve >= 4 + 22 * c + 4) { reserve -= 4 + 22 * c; commissioned = true; }
    let route: "private" | "common" | "none" = "none";
    if (commissioned && !down && y >= 16 && commonQuote < privateQuote) route = "common";
    else if (privateQuote * y - cost >= 2) route = "private";
    routes.push(route); outputs.push(route === "none" ? 0 : y);
  }
  return { routes, outputs };
}

export function experimentE() {
  const rows = Object.fromEntries(E_SCHEDULES.map((s) => [s, { endCommon: 0, privateToCommon: 0, lapse: 0, blockedEndCommon: 0 }])) as Record<ESched, { endCommon: number; privateToCommon: number; lapse: number; blockedEndCommon: number }>;
  let trajectories = 0;
  for (const s of E_SCHEDULES) for (const reserve of [6, 14, 30]) for (const q of [0.6, 1.6]) for (const entry of [true, false]) for (const outage of [false, true]) {
    trajectories++;
    const { routes } = eTrajectory(s, reserve, q, entry, outage);
    const endCommon = routes.slice(9).every((r) => r === "common");
    if (!entry) { if (endCommon) rows[s].blockedEndCommon++; continue; }
    if (endCommon) rows[s].endCommon++;
    if (endCommon && routes.slice(0, 3).every((r) => r === "private")) rows[s].privateToCommon++;
    const firstCommon = routes.indexOf("common");
    if (firstCommon >= 0 && routes.slice(firstCommon).some((r) => r !== "common")) rows[s].lapse++;
  }
  const example = { stable: eTrajectory("stable", 14, 1.6, true, false), both: eTrajectory("both", 14, 1.6, true, false) };
  return { trajectories, rows, example };
}
export const TABLE8_BOOK: Record<ESched, { endCommon: number; privateToCommon: number; lapse: number }> = {
  stable: { endCommon: 2, privateToCommon: 0, lapse: 1 }, quality: { endCommon: 4, privateToCommon: 0, lapse: 1 },
  cheap: { endCommon: 8, privateToCommon: 2, lapse: 4 }, both: { endCommon: 8, privateToCommon: 2, lapse: 4 },
};

// ---------------------------------------------------------------------------
// §11 Experiment B (128 evidence fixtures), Experiment S (22 withdrawals), remote delay (4 cases)
// ---------------------------------------------------------------------------

export function experimentB() {
  let copies = 0, copiesWithoutConsent = 0, replayAll = 0, sharedCopyWithoutConsent = 0, timeConserved = true, upkeepConserved = true;
  let discretionaryPrivateFast = 0, discretionarySharedFast = 0, fastPrivate = 0, fastShared = 0, transferredUpstream = 0;
  let amendment = 0, stop = 0, amendNoStop = 0, stopNoAmend = 0;
  const trace = Object.fromEntries([...Array(8).keys()].map((i) => [i, (i * 5 + 3) % 8]));
  for (let m = 0; m < 128; m++) {
    const request = !!(m & 1), consent = !!(m & 2), fast = !!(m & 4), burden = !!(m & 8), shared = !!(m & 16), amend = !!(m & 32), interlock = !!(m & 64);
    const copy = request && (shared ? consent : true);
    if (copy) {
      copies++;
      const copied = { ...trace };
      if (Object.keys(trace).every((k) => copied[Number(k)] === trace[Number(k)])) replayAll++; // the source is withheld; the copy replays
      if (!consent) { copiesWithoutConsent++; if (shared) sharedCopyWithoutConsent++; }
    }
    const needed = fast ? 4 : 8, released = 8 - needed;
    const discretionary = shared ? released : 0, reassigned = shared ? 0 : released;
    if (needed + discretionary + reassigned !== 8) timeConserved = false;
    if (fast && !shared) { fastPrivate++; discretionaryPrivateFast += discretionary; }
    if (fast && shared) { fastShared++; discretionarySharedFast += discretionary; }
    const upstream = burden && !shared ? 2 : 0, local = 2 - upstream;
    if (upstream + local !== 2) upkeepConserved = false;
    if (upstream) transferredUpstream++;
    if (amend) amendment++;
    if (interlock) stop++;
    if (amend && !interlock) amendNoStop++;
    if (interlock && !amend) stopNoAmend++;
  }
  return { cases: 128, copies, replayAll, copiesWithoutConsent, sharedCopyWithoutConsent, fastPrivate, fastShared, discretionaryPrivateFast, discretionarySharedFast, timeConserved, transferredUpstream, upkeepConserved, amendment, stop, amendNoStop, stopNoAmend };
}

/** Shared roots of the two stipulated routes (§11): MS0, MS1, MS8, MS9. */
export const SHARED_ROOTS: readonly MsLevel[] = ["MS0", "MS1", "MS8", "MS9"];
export function experimentS() {
  const records = MS_LEVELS.flatMap((ms) => [false, true].map((authorised) => ({
    ms, authorised, retained: authorised && !SHARED_ROOTS.includes(ms), sharedRoot: SHARED_ROOTS.includes(ms),
  })));
  return { records, withoutAuthorisation: records.filter((r) => !r.authorised && r.retained).length, withAuthorisation: records.filter((r) => r.authorised && r.retained).length };
}

export const C_LIGHT = 299_792_458; // m/s, exact SI
export const AU = 149_597_870_700; // m, defined
export function remoteDelay() {
  const deadline = 900, localResponse = 1;
  return [0.5, 2.5].flatMap((au) => {
    const rtt = (2 * au * AU) / C_LIGHT;
    return [
      { au, mode: "remote" as const, seconds: rtt, meetsDeadline: rtt <= deadline },
      { au, mode: "local_interlock" as const, seconds: localResponse, meetsDeadline: localResponse <= deadline },
    ];
  });
}

// ---------------------------------------------------------------------------
// §12 RDT witness: T/E non-equivalence with capital expiry (accounting witness, not an RDT crossing)
// ---------------------------------------------------------------------------

export function rdtWitness() {
  let pairs = 0, techUnchanged = 0, bothOperateSame = 0, noRoleEndA = 0;
  for (const w of pWorlds()) {
    if (w.regime !== "capital" || !w.researcher) continue;
    pairs++;
    const withRole = pTrajectory(w), without = pTrajectory({ ...w, researcher: false });
    const { p } = techAt(w.schedule, 0);
    if (Math.min(20, 24 * p) >= 16) {
      techUnchanged++;
      if (withRole[0].operated && without[0].operated && withRole[0].y === without[0].y && withRole[0].y >= 16) {
        bothOperateSame++;
        if (windows(without.map((c) => c.A)).end) noRoleEndA++;
      }
    }
  }
  return { pairs, techUnchanged, bothOperateSame, noRoleEndA };
}
export const RDT_BOOK = { pairs: 336, techUnchanged: 288, bothOperateSame: 72, noRoleEndA: 72 };

// ---------------------------------------------------------------------------
// Appendix B: dependency reading per address (no address is filled in by default)
// ---------------------------------------------------------------------------

export type DependencyRow = { ms: string; accessible: boolean; replaceable: string; shared_root: boolean };
/**
 * Per MS address, what a one-at-a-time withdrawal would mean on the recorded dependencies (§11 S): a shared
 * root or an irreplaceable dependency ends the service; a replaceable one survives only if an alternate
 * route is authorised. An address with no record is "not recorded", never "no dependency".
 */
export function dependencyReading(deps: DependencyRow[]) {
  return MS_LEVELS.map((ms) => {
    const here = deps.filter((d) => d.ms === ms);
    let reading: "not_recorded" | "inaccessible" | "shared_root" | "irreplaceable" | "replaceable_if_authorised" | "unresolved";
    if (!here.length) reading = "not_recorded";
    else if (here.some((d) => d.shared_root)) reading = "shared_root";
    else if (here.some((d) => d.accessible && d.replaceable === "no")) reading = "irreplaceable";
    else if (here.every((d) => !d.accessible)) reading = "inaccessible";
    else if (here.filter((d) => d.accessible).every((d) => d.replaceable === "yes")) reading = "replaceable_if_authorised";
    else reading = "unresolved";
    return { ms, records: here.length, reading, hypothetical: HYPOTHETICAL_UNLESS_DOCUMENTED.includes(ms) };
  });
}
