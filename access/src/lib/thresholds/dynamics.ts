/**
 * Phase 11 §2 — RDT, CDT and RSRS allocation rounds as executable state transitions. Pure logic.
 *
 * Sources: Book VII §4 (RDT T∧E∧I∧D with X observed apart; CDT T∧D∧G∧V locally, plus S wider; the T and D
 * of one withdrawal experiment are never copied into the other); Book V §12.9 (matched withdrawal: the
 * RDT test withdraws a specified contributor with the provider held fixed, the CDT test withdraws the
 * named provider with the contributor held fixed; the CDT local conjunction is read over a final window
 * and a final-window pass is not attributed backwards; observed exclusion is unknown in a model).
 *
 * Every step re-runs the RSRS scheduler three times on the identical round input: as is, without the
 * contributor group's bearers, and without the provider's bearers. Nothing else differs between them.
 * The output is per operation and per register. It names no person, carries no score and cannot be
 * used to exclude or employ anyone: `assertNoPersonDecision` rejects any such field on the way in.
 */
import { schedule, type Policy, type ScheduleInput, type ScheduleResult } from "@/lib/rsrs/core";

export type Disp = "supported" | "contradicted" | "unresolved" | "not_observed";

/** Declared institutional inputs for one step. Unknown stays unknown (null), never false. */
export type StepDeclared = {
  E?: boolean | null;   // RDT: positive comparative economic advantage of the substitution (declared comparison)
  I?: boolean | null;   // RDT: operative institutional authority to enact the substitution
  X?: "observed" | "not_observed" | null; // RDT: exclusion, observed independently; never computed
  basicProvisionFunded?: boolean | null; reserveAboveFloor?: boolean | null; repairRoute?: boolean | null; // CDT D
  appealCompleted?: boolean | null; bindingAmendment?: boolean | null; consequentialChange?: boolean | null; // CDT G
  privateReturnVeto?: boolean | null;   // CDT V is the absence of this veto
  upstreamDisplaced?: boolean | null;   // CDT S fails when a dependency is displaced across the wider boundary
};

export type SeriesSpec = {
  contributorBearers: string[];   // bearer codes of the specified contributor group (the RDT withdrawal)
  providerOwner: string;          // owner label of the capital-mediated provider (the CDT withdrawal)
  essentialOps: string[];         // operation codes of the essential task panel P (empty = all ready operations)
  floor: number;                  // absolute adequacy: essential operations that must be covered
  relative: number;               // reference-loss tolerance: share of the matched reference that must be kept (0.95 in Book V)
  window: number;                 // durability window in steps
  dependenceTolerance: number;    // |Δ dependence| below this is "unchanged"
};

const PERSON_KEYS = /^(person|people|worker|employee|employ|employment|hire|fire|dismiss|terminate|exclude|exclusion_decision|blacklist|score|rank|credit_score|eligib)/i;

/** RDT/CDT findings may never be turned into a decision about a person. Refuses such fields anywhere in the input. */
export function assertNoPersonDecision(x: unknown, path = ""): void {
  if (x && typeof x === "object") {
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      if (PERSON_KEYS.test(k)) throw new Error(`person_decision_field_refused:${path}${k}`);
      assertNoPersonDecision(v, `${path}${k}.`);
    }
  }
}

function coverage(input: ScheduleInput, r: ScheduleResult, essential: string[]) {
  const code = new Map(input.ops.map((o) => [o.id, o.code]));
  const assigned = r.assignments.map((a) => code.get(a.op)!).filter(Boolean);
  const panel = essential.length ? essential : input.ops.map((o) => o.code);
  return { covered: panel.filter((c) => assigned.includes(c)), panel };
}

function dependence(input: ScheduleInput, r: ScheduleResult, essential: string[], providerOwner: string) {
  const owner = new Map(input.bearers.map((b) => [b.id, b.owner]));
  const code = new Map(input.ops.map((o) => [o.id, o.code]));
  const panel = new Set(essential.length ? essential : input.ops.map((o) => o.code));
  const ess = r.assignments.filter((a) => panel.has(code.get(a.op)!));
  if (!ess.length) return null; // nothing allocated: dependence is not observed, not zero
  return ess.filter((a) => a.bundle.some((b) => owner.get(b) === providerOwner)).length / ess.length;
}

const tri = (v: boolean | null | undefined): Disp => (v === true ? "supported" : v === false ? "contradicted" : "unresolved");
const and = (...xs: Disp[]): Disp => (xs.every((x) => x === "supported") ? "supported" : xs.some((x) => x === "contradicted") ? "contradicted" : "unresolved");

export type StepState = {
  t: number;
  base: { covered: string[]; panel: string[]; dependence: number | null; bundles: Record<string, string[]> };
  withoutContributor: { covered: string[]; dependence: number | null };
  withoutProvider: { covered: string[] };
  rdt: { T: Disp; E: Disp; I: Disp; D: Disp; X: Disp; feasibility: Disp };
  cdt: { T: Disp; D: Disp; G: Disp; V: Disp; S: Disp; local: Disp; wider: Disp; window: { local: Disp; wider: Disp; complete: boolean } };
  substitution: "increases_capital_dependence" | "decreases_capital_dependence" | "leaves_capital_dependence_unchanged" | "not_observed";
  notes: string[];
};

/** Retention test shared by both thresholds but evaluated on its own withdrawal: absolute floor and relative tolerance. */
function retained(covered: number, reference: number, s: SeriesSpec): Disp {
  if (reference === 0) return "unresolved"; // no matched reference: cannot test retention
  return covered >= s.floor && covered >= s.relative * reference ? "supported" : "contradicted";
}

/** One transition: previous states + this round's input and declared inputs → next state. */
export function step(prev: StepState[], input: ScheduleInput, policy: Policy, spec: SeriesSpec, declared: StepDeclared): StepState {
  assertNoPersonDecision(declared);
  const contributorIds = new Set(input.bearers.filter((b) => spec.contributorBearers.includes(b.code)).map((b) => b.id));
  const providerIds = new Set(input.bearers.filter((b) => b.owner === spec.providerOwner).map((b) => b.id));
  const base = schedule(input, policy);
  const noH = schedule({ ...input, bearers: input.bearers.filter((b) => !contributorIds.has(b.id)) }, policy);
  const noP = schedule({ ...input, bearers: input.bearers.filter((b) => !providerIds.has(b.id)) }, policy);
  const cb = coverage(input, base, spec.essentialOps), ch = coverage(input, noH, spec.essentialOps), cp = coverage(input, noP, spec.essentialOps);
  const depBase = dependence(input, base, spec.essentialOps, spec.providerOwner), depNoH = dependence(input, noH, spec.essentialOps, spec.providerOwner);
  const notes: string[] = [];
  if (!contributorIds.size) notes.push("contributor_bearers_not_in_round_input");
  if (!providerIds.size) notes.push("provider_bearers_not_in_round_input");

  // RDT (contributor withdrawn, provider held fixed)
  const T = retained(ch.covered.length, cb.covered.length, spec);
  const history = [...prev.slice(-(spec.window - 1)).map((p) => p.rdt.T), T];
  const D: Disp = history.length < spec.window ? "unresolved" : and(...history);
  const X: Disp = declared.X === "observed" ? "supported" : declared.X === "not_observed" ? "not_observed" : "not_observed";
  const rdt = { T, E: tri(declared.E), I: tri(declared.I), D, X, feasibility: and(T, tri(declared.E), tri(declared.I), D) };

  // CDT (provider withdrawn, contributor held fixed) — its own T and D, never copied from the RDT test
  const cT = retained(cp.covered.length, cb.covered.length, spec);
  const cD = and(tri(declared.basicProvisionFunded), tri(declared.reserveAboveFloor), tri(declared.repairRoute));
  const G = and(tri(declared.appealCompleted), tri(declared.bindingAmendment), tri(declared.consequentialChange));
  const V: Disp = declared.privateReturnVeto == null ? "unresolved" : declared.privateReturnVeto ? "contradicted" : "supported";
  const S: Disp = declared.upstreamDisplaced == null ? "unresolved" : declared.upstreamDisplaced ? "contradicted" : "supported";
  const local = and(cT, cD, G, V), wider = and(local, S);
  const recent = [...prev.slice(-(spec.window - 1)).map((p) => p.cdt), { local, wider }];
  const complete = recent.length >= spec.window;
  const cdt = {
    T: cT, D: cD, G, V, S, local, wider,
    // A final-window pass needs every step in the window; it is not attributed to earlier steps.
    window: { local: complete ? and(...recent.map((r) => r.local)) : "unresolved" as Disp, wider: complete ? and(...recent.map((r) => r.wider)) : "unresolved" as Disp, complete },
  };

  let substitution: StepState["substitution"] = "not_observed";
  if (depBase !== null && depNoH !== null) {
    const delta = depNoH - depBase;
    substitution = delta > spec.dependenceTolerance ? "increases_capital_dependence" : delta < -spec.dependenceTolerance ? "decreases_capital_dependence" : "leaves_capital_dependence_unchanged";
  }
  if (rdt.feasibility === "supported" && cdt.local !== "supported") notes.push("rdt_reached_without_cdt");
  const code = new Map(input.ops.map((o) => [o.id, o.code]));
  const kind = new Map(input.bearers.map((b) => [b.id, `${b.kind}:${b.owner}`]));
  const bundles = Object.fromEntries(base.assignments.map((a) => [code.get(a.op)!, a.bundle.map((b) => kind.get(b)!).sort()]));
  return {
    t: prev.length,
    base: { covered: cb.covered, panel: cb.panel, dependence: depBase, bundles },
    withoutContributor: { covered: ch.covered, dependence: depNoH },
    withoutProvider: { covered: cp.covered },
    rdt, cdt, substitution, notes,
  };
}

/**
 * Time series over the stored steps: research-resource reallocation, capability retention, opportunity
 * recovery and capital-dependence transformation. Each is reported separately; none is combined.
 */
export function seriesReading(steps: StepState[]) {
  const reallocation = steps.map((s, i) => {
    if (i === 0) return null;
    const prev = steps[i - 1].base.bundles, keys = new Set([...Object.keys(prev), ...Object.keys(s.base.bundles)]);
    if (!keys.size) return null;
    let moved = 0;
    for (const k of keys) if (JSON.stringify(prev[k] ?? null) !== JSON.stringify(s.base.bundles[k] ?? null)) moved++;
    return moved / keys.size;
  });
  const first = steps[0]?.base.covered ?? [];
  const retention = steps.map((s) => (first.length ? s.base.covered.filter((c) => first.includes(c)).length / first.length : null));
  // Opportunity continuity of the essential panel: uninterrupted, interrupted, recovered — kept apart.
  const full = steps.map((s) => s.base.panel.length > 0 && s.base.covered.length === s.base.panel.length);
  let route: "uninterrupted" | "interrupted" | "recovered" | "never_effective" | "not_observed" = steps.length ? "never_effective" : "not_observed";
  let lapses = 0, everFull = false;
  full.forEach((f, i) => {
    if (f) { if (!everFull) route = "uninterrupted"; else if (i > 0 && !full[i - 1]) route = "recovered"; everFull = true; }
    else if (everFull) { if (full[i - 1]) lapses++; route = "interrupted"; }
  });
  const dep = steps.map((s) => s.base.dependence);
  const obs = dep.filter((d): d is number => d !== null);
  const transformation = obs.length < 2 ? "not_observed" : obs[obs.length - 1] > obs[0] + 1e-9 ? "dependence_rose" : obs[obs.length - 1] < obs[0] - 1e-9 ? "dependence_fell" : "dependence_unchanged";
  return {
    steps: steps.length, reallocation, capabilityRetention: retention,
    opportunity: { route, lapses, fullByStep: full },
    capitalDependence: { byStep: dep, transformation },
    substitution: steps.map((s) => s.substitution),
    rdtFeasibility: steps.map((s) => s.rdt.feasibility), cdtLocalWindow: steps.map((s) => s.cdt.window.local),
    // The two are read side by side and never merged.
    rdtWithoutCdt: steps.filter((s) => s.rdt.feasibility === "supported" && s.cdt.local !== "supported").length,
  };
}
