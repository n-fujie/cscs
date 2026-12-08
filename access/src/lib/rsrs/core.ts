/**
 * Book V — Research Operational-Shape Redistribution System (RSRS). Pure rules, no database.
 *
 * Section numbers refer to Book V of the 2026-12-07 monograph. What this file does and does not do:
 * - It allocates *operations* to *bundles* of material components (§7.1), never ranks persons. There is
 *   no person-level score anywhere in RSRS; policies are compared by a vector (§7), not a total.
 * - The scheduler is a finite greedy heuristic on the ready batch (§12, §12.1). The exact reference
 *   (§12.12) exists so its regret is visible; neither is claimed to be optimal over time.
 * - Proposed capabilities are not achieved capabilities (§9). Unknown capability is not zero capability,
 *   but it cannot authorise a production assignment; it may justify a bounded exploratory test (§7).
 * - Allocation never authorises a bodily intervention, an augmentation or control of an instrument (§9,
 *   §13). Those operations need a separate, adopted approval before they may start.
 * - Substitution, exclusion, retention, new generation, inheritance, standard revision and effective
 *   access are separate records (§8, §11); one never stands in for another.
 */

// ---------- §5 operational taxonomy (Table 1) ----------

export const PATTERNS = [
  "repetition", "optimisation", "discrimination", "composition", "invention",
  "method_revision", "criterion_revision", "augmentation", "governance",
] as const;
export type Pattern = (typeof PATTERNS)[number];

/** Table 1: example and validation for each provisional pattern. An operation may have several. */
export const PATTERN_TABLE: Record<Pattern, { example: string; validation: string }> = {
  repetition: { example: "Standard assay", validation: "Calibration and replication" },
  optimisation: { example: "Parameter search", validation: "Held-out performance" },
  discrimination: { example: "Novel sensor response", validation: "Controls and intervention" },
  composition: { example: "Instrument integration", validation: "Interface and system tests" },
  invention: { example: "New detector", validation: "Independent demonstration" },
  method_revision: { example: "New measurement procedure", validation: "Comparative error tests" },
  criterion_revision: { example: "New improvement rule", validation: "Cross-version audit" },
  augmentation: { example: "New sensory interface", validation: "Consent, retention, transfer" },
  governance: { example: "Allocation rule change", validation: "Effective appeal and revision" },
};

// ---------- bearers, components, hazards ----------

export const BEARER_KINDS = ["human", "ai", "robot", "instrument", "sensor", "compute", "calibration", "composite"] as const;
export type BearerKind = (typeof BEARER_KINDS)[number];
export const MACHINE_KINDS: readonly BearerKind[] = ["ai", "robot", "instrument", "sensor", "compute", "calibration", "composite"];

/**
 * §9, §13: what an operation could do to a body or the world. `instrument_control` and
 * `body_intervention` (and any augmentation) are never started by an allocation alone.
 */
export const HAZARDS = ["none", "instrument_control", "body_intervention"] as const;
export type Hazard = (typeof HAZARDS)[number];

export function needsApproval(op: { hazard: Hazard; patterns: readonly string[] }): boolean {
  return op.hazard !== "none" || op.patterns.includes("augmentation");
}

// ---------- §13 lifecycles ----------

/** §13: proposed, validated, allocated, running, independently checked, completed or failed. */
export const OP_STATUSES = ["proposed", "validated", "allocated", "running", "checking", "completed", "cancelled", "retired"] as const;
export type OpStatus = (typeof OP_STATUSES)[number];

/** Cancellation (by the network) and withdrawal (by a bearer) are separate states (§13). */
export const ASSIGNMENT_STATUSES = ["proposed", "reserved", "running", "checking", "completed", "failed", "withdrawn", "cancelled"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ASSIGNMENT_ACTIONS = ["consent", "refuse", "reserve", "start", "submit", "verify_pass", "verify_fail", "withdraw", "cancel"] as const;
export type AssignmentAction = (typeof ASSIGNMENT_ACTIONS)[number];

const ASSIGNMENT_FROM: Record<AssignmentAction, readonly AssignmentStatus[]> = {
  consent: ["proposed"], refuse: ["proposed"], reserve: ["proposed"], start: ["reserved"], submit: ["running"],
  verify_pass: ["checking"], verify_fail: ["checking"], withdraw: ["proposed", "reserved", "running"], cancel: ["proposed", "reserved", "running"],
};
const ASSIGNMENT_TO: Partial<Record<AssignmentAction, AssignmentStatus>> = {
  reserve: "reserved", start: "running", submit: "checking", verify_pass: "completed", verify_fail: "failed", withdraw: "withdrawn", cancel: "cancelled",
};

export function assignmentNext(status: AssignmentStatus, action: AssignmentAction): { ok: true; to: AssignmentStatus } | { ok: false; reason: string } {
  if (!ASSIGNMENT_FROM[action].includes(status)) return { ok: false, reason: "transition_not_allowed" };
  if (action === "refuse") return { ok: true, to: "withdrawn" };
  return { ok: true, to: ASSIGNMENT_TO[action] ?? status };
}

/** What the operation becomes after an assignment event. Failed or withdrawn work returns to the queue (§4). */
export function operationAfter(action: AssignmentAction): OpStatus | null {
  switch (action) {
    case "start": return "running";
    case "submit": return "checking";
    case "verify_pass": return "completed";
    case "verify_fail": case "withdraw": case "cancel": case "refuse": return "validated";
    default: return null;
  }
}

/**
 * §4: an operation may be retired only after its dependants and residual scientific functions are
 * checked. Unmet demand stays visible; it is never removed to improve an indicator.
 */
export function retirementProblems(op: { status: OpStatus; residualFunctions: string | null }, dependants: { code: string; status: OpStatus }[]): string[] {
  const p: string[] = [];
  if (!["validated", "completed", "proposed"].includes(op.status)) p.push("retire_status");
  if (!op.residualFunctions?.trim()) p.push("retire_residual_missing");
  const live = dependants.filter((d) => !["completed", "cancelled", "retired"].includes(d.status));
  if (live.length) p.push("retire_live_dependants");
  return p;
}

// ---------- §9 capabilities: proposed is not achieved ----------

export const CLAIM_KINDS = ["ordinary", "augmentation"] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];
export const TEST_KINDS = ["performance", "calibration", "retention", "transfer"] as const;
export type TestKind = (typeof TEST_KINDS)[number];
export const CAP_STATUSES = ["proposed", "testing", "verified", "not_established", "expired"] as const;
export type CapStatus = (typeof CAP_STATUSES)[number];

/** §9: a capability record is updated only after validated performance, retention and transfer tests. */
export function requiredTests(kind: ClaimKind): TestKind[] {
  return kind === "augmentation" ? ["performance", "retention", "transfer"] : ["performance"];
}

export type CapTest = { kind: TestKind; outcome: "pass" | "fail"; testedBy: string; at: Date };

/**
 * A test counts only if someone other than the claimant (and other than the human bearer it describes)
 * ran it. The latest independent result of each required kind decides; a failure leaves the capability
 * not established, a missing test leaves it proposed/testing — never zero, never verified.
 */
export function capabilityStatus(c: { kind: ClaimKind; claimedBy: string; bearerProfile: string | null; validUntil: Date | null; tests: CapTest[] }, now = new Date()): { status: CapStatus; missing: TestKind[]; ignored: number } {
  const independent = c.tests.filter((t) => t.testedBy !== c.claimedBy && t.testedBy !== c.bearerProfile);
  const latest = new Map<TestKind, CapTest>();
  for (const t of [...independent].sort((a, b) => a.at.getTime() - b.at.getTime())) latest.set(t.kind, t);
  const req = requiredTests(c.kind);
  const missing = req.filter((k) => !latest.has(k));
  const ignored = c.tests.length - independent.length;
  if (req.some((k) => latest.get(k)?.outcome === "fail")) return { status: "not_established", missing, ignored };
  if (missing.length) return { status: independent.length ? "testing" : "proposed", missing, ignored };
  if (c.validUntil && c.validUntil <= now) return { status: "expired", missing, ignored };
  return { status: "verified", missing, ignored };
}

// ---------- §12.11 refusal, exit, appeal, re-entry ----------

export const PARTICIPATION_STATES = ["active", "refused", "exited", "appeal_pending", "eligible"] as const;
export type ParticipationState = (typeof PARTICIPATION_STATES)[number];
export const PARTICIPATION_ACTIONS = ["refuse", "resume", "exit", "appeal", "resolve", "reenter"] as const;
export type ParticipationAction = (typeof PARTICIPATION_ACTIONS)[number];

const PART: Record<ParticipationAction, { from: readonly ParticipationState[]; to: ParticipationState; self: boolean }> = {
  refuse: { from: ["active"], to: "refused", self: true },
  resume: { from: ["refused"], to: "active", self: true },
  exit: { from: ["active", "refused"], to: "exited", self: true },
  appeal: { from: ["exited", "refused"], to: "appeal_pending", self: true },
  resolve: { from: ["appeal_pending"], to: "eligible", self: false },
  reenter: { from: ["eligible"], to: "active", self: true },
};

/**
 * Refusal, rest and exit are legitimate states (§2). They block assignment, never existence or basic
 * provision, and leave no adverse score. An appeal with no one holding authority stays pending (§12.11).
 */
export function participationNext(state: ParticipationState, action: ParticipationAction, actor: { isSelf: boolean; hasAuthority: boolean }): { ok: true; to: ParticipationState } | { ok: false; reason: string } {
  const r = PART[action];
  if (!r.from.includes(state)) return { ok: false, reason: "transition_not_allowed" };
  if (r.self && !actor.isSelf) return { ok: false, reason: "only_the_participant" };
  if (!r.self && actor.isSelf) return { ok: false, reason: "appellant_cannot_resolve" };
  if (!r.self && !actor.hasAuthority) return { ok: false, reason: "no_authority_stays_pending" };
  return { ok: true, to: r.to };
}

// ---------- §8, §11 redistribution event register ----------

/**
 * The seven things the spec asks to keep apart. Each has its own required fields and the inference it
 * must not license.
 */
export const EVENT_KINDS = ["substitution", "exclusion", "retention", "new_generation", "inheritance", "standard_revision", "effective_access"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const EVENT_RULES: Record<EventKind, { requires: string[]; doesNotShow: string }> = {
  substitution: { requires: ["operation", "fromBearer", "toBearer", "performanceContract"], doesNotShow: "Substituting a bearer for an operation is not excluding the former bearer; any access or employment termination is a separate exclusion record (§8)." },
  exclusion: { requires: ["bearer", "accessEnded", "decidedBy"], doesNotShow: "An exclusion record is an observation (RDE, X). It is never caused or authorised by RSRS, and it is not the retirement of an operation (§8)." },
  retention: { requires: ["capability", "retentionTest", "interval"], doesNotShow: "Retaining a capability in a record is not retaining the material capacity; physical loss needs an independent test (§11)." },
  new_generation: { requires: ["parentOperations", "interface", "proposedTest"], doesNotShow: "A new question or capability is not a discovery; novelty needs comparison against prior knowledge (§10.1)." },
  inheritance: { requires: ["fromBearer", "toBearer", "procedure", "transferTest"], doesNotShow: "Inheritance records an evidenced transfer of a procedure or criterion; historical contribution confers no live authority (§6, §11)." },
  standard_revision: { requires: ["contract", "crossVersionTest", "lostCapacities"], doesNotShow: "A revised standard is not an improvement until cross-version tests and the record of lost capacities are public (§11)." },
  effective_access: { requires: ["bearer", "resource", "actualUse", "interval"], doesNotShow: "A nominal right is not effective access; access is shown by actual use within the interval (§12.5)." },
};

export function eventProblems(kind: EventKind, fields: Record<string, unknown>, evidence: string | null): string[] {
  const p = EVENT_RULES[kind].requires.filter((f) => typeof fields[f] !== "string" || !(fields[f] as string).trim()).map((f) => `missing:${f}`);
  if (!evidence?.trim()) p.push("missing:evidence");
  return p;
}

// ---------- §7, §7.1, §12 the allocation model ----------

export const POLICIES = ["cost_first", "integration_first", "replication_first", "identifier"] as const;
export type Policy = (typeof POLICIES)[number];

export type SOp = {
  id: string; code: string; caps: string[]; duration: number; dependsOn: string[]; replicates: string | null;
  hazard: Hazard; patterns: string[]; exploratory: boolean; status: OpStatus; evidenceValid: boolean;
  /** Failure domains of the bundle already used for this op (completed or currently allocated), if any. */
  bundleDomains?: string[] | null;
};
export type SCap = { cap: string; status: CapStatus };
export type SBearer = {
  id: string; code: string; kind: BearerKind; owner: string; failureDomains: string[]; capacity: number; costPerUnit: number;
  caps: SCap[]; consenting: boolean;
};
export type ScheduleInput = { ops: SOp[]; bearers: SBearer[]; budget: number; maxBundle?: number };

export type Assignment = { op: string; bundle: string[]; cost: number; humanTime: number; machineTime: number; domains: string[]; needsApproval: boolean };

/** Binding constraints reported for unmet demand (§7: "the system reports unmet demand and the binding constraints"). */
export const UNMET_REASONS = [
  "dependency_unmet", "evidence_expired", "no_bearer", "proposed_only", "capability_expired", "consent_absent",
  "capacity_exhausted", "budget_exhausted", "independence_unestablished", "independence_violated",
] as const;
export type UnmetReason = (typeof UNMET_REASONS)[number];

export type Metrics = {
  ready: number; assigned: number; unmet: number; coverage: number; humanTime: number; machineTime: number; cost: number;
  concentration: number; replicationsPlaced: number; exploratory: number; checks: number;
};
export type ScheduleResult = { policy: Policy | "exact"; assignments: Assignment[]; unmet: { op: string; reasons: UnmetReason[] }[]; metrics: Metrics };

const isHuman = (b: SBearer) => b.kind === "human";

/** Ready batch: validated, current evidence, every dependency completed (precedence, §7). */
export function readyOps(ops: SOp[]): { ready: SOp[]; blocked: { op: string; reasons: UnmetReason[] }[] } {
  const done = new Set(ops.filter((o) => o.status === "completed").map((o) => o.id));
  const ready: SOp[] = [], blocked: { op: string; reasons: UnmetReason[] }[] = [];
  for (const o of ops) {
    if (o.status !== "validated") continue;
    const r: UnmetReason[] = [];
    if (!o.dependsOn.every((d) => done.has(d))) r.push("dependency_unmet");
    if (!o.evidenceValid) r.push("evidence_expired");
    if (r.length) blocked.push({ op: o.id, reasons: r }); else ready.push(o);
  }
  return { ready, blocked };
}

type Eligible = (b: SBearer, cap: string) => boolean;

/** Minimal bundles (size ≤ max) whose members together cover the operation's required capabilities. */
export function coverBundles(op: SOp, bearers: SBearer[], has: Eligible, max = 3): SBearer[][] {
  const useful = bearers.filter((b) => op.caps.some((c) => has(b, c)));
  const out: SBearer[][] = [];
  const covers = (set: SBearer[]) => op.caps.every((c) => set.some((b) => has(b, c)));
  const rec = (start: number, cur: SBearer[]) => {
    if (cur.length && covers(cur)) {
      if (cur.every((_, i) => !covers(cur.filter((__, j) => j !== i)))) out.push([...cur]);
      return;
    }
    if (cur.length === max) return;
    for (let i = start; i < useful.length; i++) { cur.push(useful[i]); rec(i + 1, cur); cur.pop(); }
  };
  rec(0, []);
  return out;
}

const verifiedHas = (exploratory: boolean): Eligible => (b, cap) => b.caps.some((c) => c.cap === cap && (c.status === "verified" || (exploratory && (c.status === "proposed" || c.status === "testing"))));

function bundleCost(bundle: SBearer[], d: number) {
  return bundle.reduce((s, b) => s + b.costPerUnit * d, 0);
}
function domainsOf(bundle: SBearer[]): { domains: string[]; unknown: boolean } {
  return { domains: [...new Set(bundle.flatMap((b) => b.failureDomains))].sort(), unknown: bundle.some((b) => b.failureDomains.length === 0) };
}

type State = { cap: Map<string, number>; budget: number; placed: Map<string, string[]>; checks: number };

/** Independence partners of an op: the op it replicates, and the ops that replicate it. */
function partners(op: SOp, ops: SOp[]): SOp[] {
  return ops.filter((o) => (op.replicates && o.id === op.replicates) || o.replicates === op.id);
}

function admissible(op: SOp, bundle: SBearer[], ops: SOp[], st: State): UnmetReason | null {
  st.checks++;
  const d = op.duration;
  if (bundle.some((b) => (st.cap.get(b.id) ?? 0) < d)) return "capacity_exhausted";
  if (bundleCost(bundle, d) > st.budget + 1e-9) return "budget_exhausted";
  const ps = partners(op, ops);
  if (ps.length) {
    const { domains, unknown } = domainsOf(bundle);
    // §7.1: unknown common dependencies make independence unestablished, not satisfied.
    if (unknown) return "independence_unestablished";
    for (const p of ps) {
      const other = st.placed.get(p.id) ?? p.bundleDomains ?? null;
      if (other && other.some((x) => domains.includes(x))) return "independence_violated";
    }
  }
  return null;
}

function explainUnmet(op: SOp, bearers: SBearer[], ops: SOp[], st: State, max: number): UnmetReason[] {
  const consenting = bearers.filter((b) => !isHuman(b) || b.consenting);
  const prod = coverBundles(op, consenting, verifiedHas(op.exploratory), max);
  if (prod.length) {
    const rs = new Set<UnmetReason>();
    for (const b of prod) { const r = admissible(op, b, ops, st); if (r) rs.add(r); }
    return rs.size ? [...rs] : ["capacity_exhausted"];
  }
  if (coverBundles(op, bearers, verifiedHas(op.exploratory), max).length) return ["consent_absent"];
  const out: UnmetReason[] = [];
  if (coverBundles(op, bearers, (b, c) => b.caps.some((x) => x.cap === c && x.status === "expired"), max).length) out.push("capability_expired");
  if (!op.exploratory && coverBundles(op, bearers, (b, c) => b.caps.some((x) => x.cap === c && (x.status === "proposed" || x.status === "testing" || x.status === "verified")), max).length) out.push("proposed_only");
  return out.length ? out : ["no_bearer"];
}

function priority(policy: Policy, op: SOp, bundle: SBearer[], ops: SOp[]): (number | string)[] {
  const cost = bundleCost(bundle, op.duration);
  const human = bundle.filter(isHuman).length;
  const dependants = ops.filter((o) => o.dependsOn.includes(op.id)).length;
  switch (policy) {
    case "cost_first": return [cost, op.code, bundle.map((b) => b.code).join()];
    // Book V §12.1 "RSRS": ready integration (synthesis) first, then machine use, then cost.
    case "integration_first": return [-op.dependsOn.length, human, cost, -dependants, op.code, bundle.map((b) => b.code).join()];
    // §12.11 commons amendment: independent replication first.
    case "replication_first": return [op.replicates ? 0 : 1, cost, op.code, bundle.map((b) => b.code).join()];
    case "identifier": return [op.code, cost, bundle.map((b) => b.code).join()];
  }
}
function cmp(a: (number | string)[], b: (number | string)[]) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    return typeof a[i] === "number" ? (a[i] as number) - (b[i] as number) : String(a[i]) < String(b[i]) ? -1 : 1;
  }
  return 0;
}

function initState(input: ScheduleInput): State {
  return { cap: new Map(input.bearers.map((b) => [b.id, b.capacity])), budget: input.budget, placed: new Map(), checks: 0 };
}

function take(st: State, op: SOp, bundle: SBearer[]): Assignment {
  for (const b of bundle) st.cap.set(b.id, (st.cap.get(b.id) ?? 0) - op.duration);
  const cost = bundleCost(bundle, op.duration);
  st.budget -= cost;
  const { domains } = domainsOf(bundle);
  st.placed.set(op.id, domains);
  const h = bundle.filter(isHuman).length;
  return { op: op.id, bundle: bundle.map((b) => b.id), cost, humanTime: h * op.duration, machineTime: (bundle.length - h) * op.duration, domains, needsApproval: needsApproval(op) };
}

function metrics(input: ScheduleInput, ready: SOp[], a: Assignment[], unmet: number, checks: number): Metrics {
  const byOwner = new Map<string, number>();
  const owner = new Map(input.bearers.map((b) => [b.id, b.owner]));
  let total = 0;
  for (const x of a) {
    const ops = input.ops.find((o) => o.id === x.op)!;
    for (const b of x.bundle) { const o = owner.get(b)!; byOwner.set(o, (byOwner.get(o) ?? 0) + ops.duration); total += ops.duration; }
  }
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    ready: ready.length, assigned: a.length, unmet, coverage: ready.length ? r(a.length / ready.length) : 1,
    humanTime: a.reduce((s, x) => s + x.humanTime, 0), machineTime: a.reduce((s, x) => s + x.machineTime, 0), cost: r(a.reduce((s, x) => s + x.cost, 0)),
    concentration: total ? r(Math.max(...byOwner.values()) / total) : 0,
    replicationsPlaced: a.filter((x) => input.ops.find((o) => o.id === x.op)?.replicates).length,
    exploratory: a.filter((x) => input.ops.find((o) => o.id === x.op)?.exploratory).length, checks,
  };
}

/**
 * §12.1 graph-constrained greedy scheduler on the ready batch. Repeatedly enumerates admissible
 * operation–bundle pairs (capacity, budget, verified capability, consent, failure-domain independence)
 * and takes the first under the policy's ordering. Not optimal (§12.12).
 */
export function schedule(input: ScheduleInput, policy: Policy): ScheduleResult {
  const max = input.maxBundle ?? 3;
  const st = initState(input);
  const { ready, blocked } = readyOps(input.ops);
  const consenting = input.bearers.filter((b) => !isHuman(b) || b.consenting);
  const options = new Map(ready.map((o) => [o.id, coverBundles(o, consenting, verifiedHas(o.exploratory), max)]));
  const left = new Set(ready.map((o) => o.id));
  const out: Assignment[] = [];
  for (;;) {
    let best: { op: SOp; bundle: SBearer[]; key: (number | string)[] } | null = null;
    for (const op of ready) {
      if (!left.has(op.id)) continue;
      for (const b of options.get(op.id)!) {
        if (admissible(op, b, input.ops, st)) continue;
        const key = priority(policy, op, b, input.ops);
        if (!best || cmp(key, best.key) < 0) best = { op, bundle: b, key };
      }
    }
    if (!best) break;
    out.push(take(st, best.op, best.bundle));
    left.delete(best.op.id);
  }
  const unmet = [...blocked, ...ready.filter((o) => left.has(o.id)).map((o) => ({ op: o.id, reasons: explainUnmet(o, input.bearers, input.ops, st, max) }))];
  return { policy, assignments: out, unmet, metrics: metrics(input, ready, out, unmet.length, st.checks) };
}

/**
 * §12.12 exact reference on the same ready batch: exhaustive search (skip, or one admissible bundle per
 * operation) maximising completed operations, then minimising cost. Exponential, so bounded: returns
 * null above `limit` ready operations, and says so rather than pretending.
 */
export function exactReference(input: ScheduleInput, limit = 9): ScheduleResult | null {
  const max = input.maxBundle ?? 3;
  const { ready, blocked } = readyOps(input.ops);
  if (ready.length > limit) return null;
  const consenting = input.bearers.filter((b) => !isHuman(b) || b.consenting);
  const options = ready.map((o) => coverBundles(o, consenting, verifiedHas(o.exploratory), max));
  let best: { n: number; cost: number; pick: (number | null)[] } = { n: -1, cost: Infinity, pick: [] };
  const st = initState(input);
  const pick: (number | null)[] = [];
  const rec = (i: number, n: number, cost: number) => {
    if (n + (ready.length - i) < best.n) return;
    if (i === ready.length) {
      if (n > best.n || (n === best.n && cost < best.cost - 1e-9)) best = { n, cost, pick: [...pick] };
      return;
    }
    const op = ready[i];
    options[i].forEach((b, k) => {
      if (admissible(op, b, input.ops, st)) return;
      const snapCap = new Map(st.cap), snapBudget = st.budget, snapPlaced = new Map(st.placed);
      const a = take(st, op, b);
      pick.push(k); rec(i + 1, n + 1, cost + a.cost); pick.pop();
      st.cap = snapCap; st.budget = snapBudget; st.placed = snapPlaced;
    });
    pick.push(null); rec(i + 1, n, cost); pick.pop();
  };
  rec(0, 0, 0);
  const st2 = initState(input);
  const out: Assignment[] = [];
  best.pick.forEach((k, i) => { if (k !== null) out.push(take(st2, ready[i], options[i][k])); });
  const unmet = [...blocked, ...ready.filter((_, i) => best.pick[i] === null).map((o) => ({ op: o.id, reasons: ["capacity_exhausted"] as UnmetReason[] }))];
  return { policy: "exact", assignments: out, unmet, metrics: metrics(input, ready, out, unmet.length, st.checks) };
}

/**
 * §7: allocations are compared by a vector, never collapsed into a score. Returns the non-dominated
 * results (more assigned and replications; less human time, cost and concentration). A legitimate,
 * contestable decision chooses among them; the system does not.
 */
export const VECTOR: { key: keyof Metrics; better: "more" | "less" }[] = [
  { key: "assigned", better: "more" }, { key: "replicationsPlaced", better: "more" },
  { key: "humanTime", better: "less" }, { key: "cost", better: "less" }, { key: "concentration", better: "less" },
];
export function pareto<T extends { metrics: Metrics }>(rs: T[]): T[] {
  const geq = (a: Metrics, b: Metrics) => VECTOR.every((v) => (v.better === "more" ? a[v.key] >= b[v.key] : a[v.key] <= b[v.key]));
  const gt = (a: Metrics, b: Metrics) => VECTOR.some((v) => (v.better === "more" ? a[v.key] > b[v.key] : a[v.key] < b[v.key]));
  return rs.filter((r) => !rs.some((o) => o !== r && geq(o.metrics, r.metrics) && gt(o.metrics, r.metrics)));
}

/** Runs every policy and the exact reference on one input, for a matched comparison. */
export function compare(input: ScheduleInput) {
  const results = POLICIES.map((p) => schedule(input, p));
  const exact = exactReference(input);
  const nd = new Set(pareto(results).map((r) => r.policy));
  return {
    results: results.map((r) => ({ policy: r.policy, metrics: r.metrics, nonDominated: nd.has(r.policy), regret: exact ? exact.metrics.assigned - r.metrics.assigned : null })),
    exact: exact ? exact.metrics : null,
  };
}

// ---------- §11, §12.7, §12.13 successor evaluators and standard revision ----------

export const CONTRACT_STATUSES = ["proposed", "trial", "adopted", "rejected", "superseded"] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];
export const PROBE_VERDICTS = ["intact", "record_loss", "power_loss", "recognition_loss", "unwitnessed"] as const;
export type ProbeVerdict = (typeof PROBE_VERDICTS)[number];

/**
 * §12.13: a witnessed challenge at an evaluator migration. Losing an internal record is not losing
 * power; losing power (the challenge cannot change the selection) or recognition (the request has no
 * category) invalidates the successor even if output rises (§12.11, §14).
 */
export function probeVerdict(p: { witnessed: boolean; requestRecognised: boolean; challengeChangedSelection: boolean; recordAvailable: boolean }): ProbeVerdict {
  if (!p.witnessed) return "unwitnessed";
  if (!p.requestRecognised) return "recognition_loss";
  if (!p.challengeChangedSelection) return "power_loss";
  if (!p.recordAvailable) return "record_loss";
  return "intact";
}

export type CrossVersion = { workload: string; incumbent: { backlog: number; verified: number; rightsViolations: number }; successor: { backlog: number; verified: number; rightsViolations: number } };

/** Hard floors a successor may never remove (§12.7, §12.11). */
export const FLOORS = ["refusal_route", "appeal_route", "independent_replication", "basic_provision_untouched"] as const;
export type Floor = (typeof FLOORS)[number];

export function contractAdoptionProblems(c: { status: ContractStatus; crossVersion: CrossVersion | null; probe: ProbeVerdict | null; floors: Partial<Record<Floor, boolean>>; lostCapacities: string | null; proposalAdopted: boolean; trialEnded: boolean }): string[] {
  const p: string[] = [];
  if (c.status !== "trial") p.push("contract_not_in_trial");
  if (!c.crossVersion) p.push("cross_version_missing");
  else if (c.crossVersion.successor.rightsViolations > 0) p.push("successor_rights_violation");
  if (!c.probe) p.push("probe_missing");
  else if (c.probe === "power_loss" || c.probe === "recognition_loss" || c.probe === "unwitnessed") p.push(`probe_${c.probe}`);
  for (const f of FLOORS) if (!c.floors[f]) p.push(`floor_${f}`);
  if (!c.lostCapacities?.trim()) p.push("lost_capacities_missing");
  if (!c.trialEnded) p.push("trial_not_ended");
  if (!c.proposalAdopted) p.push("proposal_not_adopted");
  return p;
}

// ---------- §12 executed accounting comparison (Table 2) ----------

export const ACCOUNTING_POLICIES = ["professional", "market", "capital_ai", "central_ai", "distributed", "rsrs"] as const;
const SHARES = [0, 0, 0, 0.25, 0.5, 0.75];

/**
 * §12: 32 matched conditions × 6 policy labels = 192 records. Reproduces Table 2 exactly, including the
 * book's point that the RSRS access index of 1 is an assumption, not a result. Checks conservation and
 * bounds on every record; returns them so a test can fail loudly.
 */
export function accountingModel() {
  const records: { policy: string; demand: number; af: number; shock: number; cap: number; protection: number; M: number; H: number; U: number; S: number; F: number; access: number }[] = [];
  const violations: string[] = [];
  for (const demand of [80, 120]) for (const af of [0.25, 0.75]) for (const shock of [0, 0.4]) for (const cap of [40, 80]) for (const protection of [0, 1]) {
    ACCOUNTING_POLICIES.forEach((policy, i) => {
      const ai = i >= 2;
      const M = ai ? Math.min(demand * af, cap) * (1 - shock) : 0;
      const H = Math.min(100, demand - M);
      const U = Math.max(0, demand - M - H);
      const S = Math.max(0, Math.min(100, demand) - H);
      const F = SHARES[i] * S;
      const access = protection === 1 || policy === "rsrs" ? 1 : Math.max(0, 1 - S / 100);
      if (Math.abs(M + H + U - demand) > 1e-9) violations.push(`demand ${policy}`);
      if (F > S + 1e-9 || H > 100 || H < 0 || access < 0 || access > 1) violations.push(`bounds ${policy}`);
      records.push({ policy, demand, af, shock, cap, protection, M, H, U, S, F, access });
    });
  }
  const means = ACCOUNTING_POLICIES.map((policy) => {
    const rs = records.filter((r) => r.policy === policy);
    const m = (k: "H" | "U" | "F" | "access") => rs.reduce((s, r) => s + r[k], 0) / rs.length;
    return { policy, human: m("H"), unmet: m("U"), free: m("F"), access: m("access") };
  });
  return { conditions: 32, records: records.length, means, violations };
}

// ---------- seeded instances for the exact-reference benchmark ----------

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

/**
 * The §12.12 design with this project's own seeded instances: five ready tasks, three candidate
 * two-component bundles each, four component capacities of two, budget eight, costs one to four.
 * The book's keyed instances are not available, so counts are ours, not Table 10's.
 */
export function benchmarkInstance(seed: number): ScheduleInput {
  const r = mulberry(seed);
  const comps = ["K0", "K1", "K2", "K3"];
  const bearers: SBearer[] = [];
  const ops: SOp[] = [];
  for (let t = 0; t < 5; t++) {
    const caps: string[] = [];
    const seen = new Set<string>();
    for (let b = 0; b < 3; b++) {
      let i = Math.floor(r() * 4), j = Math.floor(r() * 3);
      if (j >= i) j++;
      if (i > j) [i, j] = [j, i];
      const key = `${i}${j}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const cost = 1 + Math.floor(r() * 4);
      // Each candidate bundle is a pair of components; modelled as a composite bearer per (task, bundle)
      // whose capacity is drawn from both components by a capability unique to this task.
      const cap = `T${t}`;
      caps.push(cap);
      bearers.push({ id: `B${t}${key}`, code: `T${t}:${comps[i]}+${comps[j]}`, kind: "composite", owner: `${comps[i]}+${comps[j]}`, failureDomains: [comps[i], comps[j]], capacity: 1, costPerUnit: cost, caps: [{ cap, status: "verified" }], consenting: true });
    }
    ops.push({ id: `T${t}`, code: `T${t}`, caps: [`T${t}`], duration: 1, dependsOn: [], replicates: null, hazard: "none", patterns: ["repetition"], exploratory: false, status: "validated", evidenceValid: true });
  }
  return { ops, bearers, budget: 8, maxBundle: 1 };
}

/**
 * Component capacity is shared across bundles, which the plain bearer model cannot express, so the
 * benchmark has its own small exact/greedy pair over (task, bundle) choices with shared components.
 */
export function benchmark(seeds: number) {
  let greedySum = 0, exactSum = 0, regretCount = 0, equal = 0;
  for (let s = 1; s <= seeds; s++) {
    const inst = benchmarkInstance(s);
    const choices = inst.ops.map((o) => inst.bearers.filter((b) => b.caps[0].cap === o.caps[0]));
    const fits = (used: Map<string, number>, budget: number, b: SBearer) => b.costPerUnit <= budget && b.failureDomains.every((k) => (used.get(k) ?? 0) < 2);
    const use = (used: Map<string, number>, b: SBearer) => { const u = new Map(used); for (const k of b.failureDomains) u.set(k, (u.get(k) ?? 0) + 1); return u; };
    // cost-first greedy over all (task, bundle) pairs
    let used = new Map<string, number>(), budget = inst.budget, g = 0;
    const left = new Set(inst.ops.map((o) => o.id));
    for (;;) {
      const cand = inst.ops.filter((o) => left.has(o.id)).flatMap((o) => choices[inst.ops.indexOf(o)].filter((b) => fits(used, budget, b)).map((b) => ({ o, b })))
        .sort((x, y) => x.b.costPerUnit - y.b.costPerUnit || (x.o.code < y.o.code ? -1 : 1));
      if (!cand.length) break;
      used = use(used, cand[0].b); budget -= cand[0].b.costPerUnit; left.delete(cand[0].o.id); g++;
    }
    let best = 0;
    const rec = (i: number, u: Map<string, number>, bud: number, n: number) => {
      if (i === inst.ops.length) { best = Math.max(best, n); return; }
      if (n + (inst.ops.length - i) <= best) return;
      for (const b of choices[i]) if (fits(u, bud, b)) rec(i + 1, use(u, b), bud - b.costPerUnit, n + 1);
      rec(i + 1, u, bud, n);
    };
    rec(0, new Map(), inst.budget, 0);
    greedySum += g; exactSum += best;
    if (best > g) regretCount++; else equal++;
    if (g > best) throw new Error("greedy exceeded exact");
  }
  return { instances: seeds, meanGreedy: greedySum / seeds, meanExact: exactSum / seeds, positiveRegret: regretCount, equal };
}
