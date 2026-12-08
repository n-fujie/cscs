/**
 * Book VII — The Constitution of Collective Research and Productive Power (Fujie, CSCS, 7 Dec 2026).
 * Pure rules shared by every CSCS module. No database access here, so unit tests and scripts can use it.
 *
 * Section references (§) are to Book VII unless another book is named.
 */

// ---------------------------------------------------------------------------
// §2 The Non-Conversion Constitution
// ---------------------------------------------------------------------------

/** The eight registers of §2. A common identifier may name a transaction or operation, never a person score. */
export const REGISTERS = [
  "basic_provision", "research_evidence", "capability_operation", "financial_obligation",
  "opportunity_delivery", "responsibility_control", "collective_authority", "renewal_dependency",
] as const;
export type Register = (typeof REGISTERS)[number];

/** Function of each register and the inference §2 prohibits from it (table in §2, verbatim in substance). */
export const REGISTER_RULES: Record<Register, { function: string; prohibited: string }> = {
  basic_provision: { function: "Need, accessible route and actual provision", prohibited: "Need is evidence of guilt or inferior standing." },
  research_evidence: { function: "Provenance, validation, contribution, uncertainty and authorised reuse", prohibited: "Contribution proves a debt, ownership, infringement or universal worth." },
  capability_operation: { function: "A bearer or composition meets a specified performance contract", prohibited: "Task capability grants authority over a person." },
  financial_obligation: { function: "Issuer, beneficiary, bounded exposure, reserve, terms and maturity", prohibited: "Research reputation automatically determines credit eligibility." },
  opportunity_delivery: { function: "Feasible offer, expiry, hold, handover and verified receipt", prohibited: "Approval or correction establishes real access." },
  responsibility_control: { function: "Causal junctions, competence, consent, actual decision power and review", prohibited: "Causal involvement is identical to guilt, liability or remedy." },
  collective_authority: { function: "Mandate, scope, affected participants, rule version, enactment and contestation", prohibited: "Majority approval or technical superiority establishes legitimacy." },
  renewal_dependency: { function: "Energy, labour, parts, instruments, care, finance and replacement routes", prohibited: "A functioning endpoint establishes sustainable reproduction." },
};

/** §2: five evidential dispositions. Not ordered levels of trust. Lack of a log is not a negative observation. */
export const DISPOSITIONS = ["supported", "contradicted", "unresolved", "not_observed", "not_applicable"] as const;
export type Disposition = (typeof DISPOSITIONS)[number];

/** §2: what each disposition requires before it may be recorded. */
export function dispositionProblems(d: Disposition, x: { evidence?: string | null; reason?: string | null }): string[] {
  const p: string[] = [];
  if ((d === "supported" || d === "contradicted") && !x.evidence?.trim()) p.push(`${d}_requires_evidence`);
  if (d === "not_applicable" && !x.reason?.trim()) p.push("not_applicable_requires_reason");
  return p;
}

/**
 * §3: the interface may transmit only these narrowly scoped items, each from one register to another.
 * Neither module may write the other's primary ledger; anything not listed here is refused.
 */
export const TRANSMISSIONS = {
  operation_request: { from: "capability_operation", to: "opportunity_delivery", carries: ["operation_id", "io_contract", "resource_requirements", "validity_window", "stop_condition"] },
  verified_offer: { from: "opportunity_delivery", to: "capability_operation", carries: ["offer_id", "resource", "expiry", "accountable_holder"] },
  reservation_confirmation: { from: "financial_obligation", to: "opportunity_delivery", carries: ["reservation_id", "max_exposure", "opportunity_id", "rule_version", "expiry"] },
  delivery_finding: { from: "opportunity_delivery", to: "renewal_dependency", carries: ["delivery_id", "delivered", "verified_by", "verified_at"] },
  appeal_reference: { from: "responsibility_control", to: "collective_authority", carries: ["appeal_id", "rule_version", "scope"] },
  renewal_status: { from: "renewal_dependency", to: "opportunity_delivery", carries: ["resource", "renewal_due", "status"] },
} as const satisfies Record<string, { from: Register; to: Register; carries: readonly string[] }>;
export type Transmission = keyof typeof TRANSMISSIONS;

/**
 * Specific conversions §2–§4 name as forbidden, with the reason shown to the requester. These are checked
 * before the general rule so the refusal can quote the text that forbids it.
 */
const NAMED_PROHIBITIONS: { from: Register; to: Register; reason: string }[] = [
  { from: "research_evidence", to: "financial_obligation", reason: "A validated research contribution cannot automatically become a financial guarantee (§1); research reputation does not determine credit eligibility (§2)." },
  { from: "financial_obligation", to: "research_evidence", reason: "A financial guarantee cannot validate a scientific result (§1)." },
  { from: "research_evidence", to: "collective_authority", reason: "Contribution may not convert into political rank (§4); majority or technical superiority does not establish legitimacy (§2)." },
  { from: "financial_obligation", to: "collective_authority", reason: "A guarantee issuer's contribution may not convert automatically into political rank (§4)." },
  { from: "capability_operation", to: "collective_authority", reason: "Task capability grants no authority over a person (§2)." },
  { from: "capability_operation", to: "basic_provision", reason: "A scheduler never determines basic entitlement (§3); basic support carries no contribution test." },
  { from: "research_evidence", to: "basic_provision", reason: "No contribution test may be imposed on basic support (§3)." },
  { from: "financial_obligation", to: "basic_provision", reason: "Basic provision is independent of productive or financial participation (§8, gate: reach and existence)." },
  { from: "basic_provision", to: "responsibility_control", reason: "Need is not evidence of guilt or inferior standing (§2)." },
  { from: "opportunity_delivery", to: "research_evidence", reason: "An issuer never changes an experimental result; approval or delivery is not a scientific finding (§3)." },
];

export type ConversionDecision =
  | { allowed: true; transmission: Transmission; carries: readonly string[] }
  | { allowed: false; reason: string; prohibitedInference: string };

/** §2–§3: may a record in `from` be used, as `kind`, by a decision in `to`? */
export function checkConversion(from: Register, to: Register, kind: string): ConversionDecision {
  const named = NAMED_PROHIBITIONS.find((p) => p.from === from && p.to === to);
  if (named) return { allowed: false, reason: named.reason, prohibitedInference: REGISTER_RULES[from].prohibited };
  if (from === to) return { allowed: false, reason: "A register does not need the interface to read its own records; scoped references cross registers only.", prohibitedInference: REGISTER_RULES[from].prohibited };
  const t = (TRANSMISSIONS as Record<string, { from: Register; to: Register; carries: readonly string[] }>)[kind];
  if (!t) return { allowed: false, reason: `"${kind}" is not one of the scoped items the interface may transmit (§3).`, prohibitedInference: REGISTER_RULES[from].prohibited };
  if (t.from !== from || t.to !== to) return { allowed: false, reason: `"${kind}" goes from ${t.from} to ${t.to}, not from ${from} to ${to} (§3).`, prohibitedInference: REGISTER_RULES[from].prohibited };
  return { allowed: true, transmission: kind as Transmission, carries: t.carries };
}

/** §3: a reference carries only the declared fields; everything else is dropped, never forwarded. */
export function scopeFields(kind: Transmission, fields: Record<string, unknown>): { kept: Record<string, unknown>; dropped: string[] } {
  const allow = new Set<string>(TRANSMISSIONS[kind].carries);
  const kept: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const [k, v] of Object.entries(fields)) (allow.has(k) ? (kept[k] = v) : dropped.push(k));
  return { kept, dropped };
}

// ---------------------------------------------------------------------------
// §3 Capacity: money and instruments are not interchangeable
// ---------------------------------------------------------------------------

export type CapacityCheck = { ok: true; remaining: number } | { ok: false; reason: "capacity_unverified" | "certificate_stale" | "over_capacity" | "institution_not_operating"; detail: string };

/**
 * §3 (and Book I): a fully reserved pool admits new exposure g only when B − E ≥ g; for any other
 * component k at time t, proposed + committed allocations must not exceed verified capacity A(k,t).
 * Both are the same inequality over one resource and one unit; there is no conversion between units.
 * A stale or missing certificate blocks new commitments (servicing existing ones stays possible).
 */
export function checkCapacity(x: { available: number | null; stale: boolean; existing: number; requested: number; institutionOperating: boolean }): CapacityCheck {
  if (!x.institutionOperating) return { ok: false, reason: "institution_not_operating", detail: "The institution is in transition, run-off or expired: existing obligations are serviced, new commitments are not made (§9)." };
  if (x.available === null) return { ok: false, reason: "capacity_unverified", detail: "No verified capacity certificate covers this period (§3)." };
  if (x.stale) return { ok: false, reason: "certificate_stale", detail: "The capacity certificate is stale; new commitments wait for a fresh verification (§3)." };
  const remaining = x.available - x.existing;
  if (x.requested > remaining) return { ok: false, reason: "over_capacity", detail: `Requested ${x.requested} exceeds verified remaining capacity ${remaining} (A − committed ≥ g fails).` };
  return { ok: true, remaining: remaining - x.requested };
}

// ---------------------------------------------------------------------------
// §4 Discard thresholds: RDT, WDT and CDT share an interface, not a definition
// ---------------------------------------------------------------------------

export const THRESHOLD_KINDS = ["RDT", "WDT", "CDT"] as const;
export type ThresholdKind = (typeof THRESHOLD_KINDS)[number];

/**
 * §4. RDT/WDT: T technical retention after matched withdrawal of a contributor or cohort, E comparative
 * economic advantage, I operative institutional authority, D durability; X the observed exclusion,
 * recorded independently. CDT: T scientific retention, D material durability and reproduction, G
 * effective contestable control, V non-subordination to compulsory valorisation, S displaced
 * dependencies across an expanded boundary (wider scope only); `removal` is an observed capital-discard
 * event, which is not a threshold finding. The same letter in two kinds names a different experiment.
 */
export const THRESHOLD_REGISTERS: Record<ThresholdKind, { feasibility: readonly string[]; wider?: readonly string[]; observedApart: readonly string[] }> = {
  RDT: { feasibility: ["T", "E", "I", "D"], observedApart: ["X"] },
  WDT: { feasibility: ["T", "E", "I", "D"], observedApart: ["X"] },
  CDT: { feasibility: ["T", "D", "G", "V"], wider: ["S"], observedApart: ["removal"] },
};

export const REGISTER_MEANING: Record<ThresholdKind, Record<string, string>> = {
  RDT: { T: "Technical retention after matched withdrawal of the researcher or cohort", E: "Positive comparative economic advantage of the substitution", I: "Operative institutional authority to make it", D: "Durability of the substitution", X: "Observed exclusion (recorded apart)" },
  WDT: { T: "Technical retention after matched withdrawal of the workers in the defined industrial relation", E: "Positive comparative economic advantage of the substitution", I: "Operative institutional authority to make it", D: "Durability of the substitution", X: "Observed exclusion (recorded apart)" },
  CDT: { T: "Scientific retention without the capital relation", D: "Material durability and reproduction", G: "Effective contestable control", V: "Non-subordination to compulsory valorisation", S: "Displaced dependencies across an expanded boundary", removal: "Observed removal of the capital relation (an event, not a threshold finding)" },
};

export type Finding = { register: string; disposition: Disposition; created_at: string | Date };
export type RegisterState = { disposition: Disposition | "not_observed"; findings: number };

export type ThresholdVerdict = {
  kind: ThresholdKind;
  registers: Record<string, RegisterState>;
  /** RDT/WDT only: the economic threshold concerns E alone. */
  economicThreshold?: "established" | "not_established";
  /** The conjunction of the feasibility registers (and S for a wider CDT). */
  feasibility: "established" | "not_established" | "contradicted";
  /** Registers that keep the conjunction open, with why. Not observed is not failure. */
  open: { register: string; disposition: string }[];
  /** Observed apart: X (exclusion) or removal (capital-discard event). Never inferred from feasibility. */
  observed: Record<string, RegisterState>;
  notes: string[];
};

/** Latest finding per register, per study. Findings from another study are never read (§4: no copying). */
export function evaluateThreshold(kind: ThresholdKind, scope: "local" | "wider", findings: Finding[]): ThresholdVerdict {
  const spec = THRESHOLD_REGISTERS[kind];
  const latest = (r: string): RegisterState => {
    const xs = findings.filter((f) => f.register === r).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    return { disposition: xs.length ? xs[xs.length - 1].disposition : "not_observed", findings: xs.length };
  };
  const needed = [...spec.feasibility, ...(kind === "CDT" && scope === "wider" ? spec.wider ?? [] : [])];
  const registers = Object.fromEntries(needed.map((r) => [r, latest(r)]));
  const observed = Object.fromEntries(spec.observedApart.map((r) => [r, latest(r)]));
  const open = needed.filter((r) => registers[r].disposition !== "supported").map((r) => ({ register: r, disposition: registers[r].disposition }));
  const contradicted = needed.some((r) => registers[r].disposition === "contradicted");
  const notes: string[] = [];
  if (kind !== "CDT") notes.push("X is observed independently: feasibility does not establish that anyone was excluded, and exclusion does not establish feasibility.");
  if (kind === "CDT") {
    notes.push("A local candidate requires T ∧ D ∧ G ∧ V; a wider candidate also requires S.");
    if (observed.removal.disposition === "supported") notes.push("A capital-discard event was observed. The event alone is not a threshold finding: a stopped laboratory has not shown independence by ceasing to accumulate.");
  }
  if (kind === "WDT") notes.push("Costs, time scales and contractual powers are those of the defined industrial relation; none is copied from RDT.");
  if (open.some((o) => o.disposition === "not_observed")) notes.push("Some registers are not observed. Not observed is not a negative finding.");
  return {
    kind, registers, open, observed, notes,
    ...(kind !== "CDT" ? { economicThreshold: registers.E.disposition === "supported" ? "established" as const : "not_established" as const } : {}),
    feasibility: open.length === 0 ? "established" : contradicted ? "contradicted" : "not_established",
  };
}

/** §4 table: the political-economic reading of an RDT and a local CDT finding within one declared relation. */
export function interpretRdtCdt(rdt: boolean, cdt: boolean): string {
  if (!rdt && !cdt) return "The contributor and the organising relation may remain indispensable; evidence may also be inadequate.";
  if (rdt && !cdt) return "Technical-economic displacement of the contributor can coexist with continued capital dependence.";
  if (!rdt && cdt) return "A collectively governed alternative may retain necessary human or other contributions.";
  return "Both substitutions are feasible on their own tests; neither actual exclusion nor legitimate transition follows.";
}

// ---------------------------------------------------------------------------
// §4 Safeguards against a new creditor class
// ---------------------------------------------------------------------------

/** §4: provision, risk issuance, review and constitutional rule change are separated. */
export const MANDATE_FUNCTIONS = ["provision", "risk_issuance", "review", "rule_change"] as const;
export type MandateFunction = (typeof MANDATE_FUNCTIONS)[number];
/** §4: mandates are bounded and time-limited. */
export const MANDATE_MAX_DAYS = 365;

export function mandateProblems(existing: { function: MandateFunction; ends_at: string | Date; ended_at?: string | Date | null }[], requested: { function: MandateFunction; days: number }, now = new Date()): string[] {
  const p: string[] = [];
  if (requested.days < 1 || requested.days > MANDATE_MAX_DAYS) p.push("mandate_term_out_of_bounds");
  const active = existing.filter((m) => !m.ended_at && new Date(m.ends_at) > now);
  if (active.some((m) => m.function !== requested.function)) p.push("functions_must_be_separated");
  if (active.some((m) => m.function === requested.function)) p.push("already_holds_this_mandate");
  return p;
}

export type IncidenceInput = { profileId: string; activePledges: number; mandates: MandateFunction[] }[];

/**
 * §4: the facts that would show a guarantee-holding group turning into a controlling creditor class.
 * Reported as facts; there is no single risk number. Domination without a valorisation circuit is a
 * different diagnosis and is reported separately (concentration of mandates by itself).
 */
export function creditorClassReport(rows: IncidenceInput) {
  const pledgers = rows.filter((r) => r.activePledges > 0);
  const holders = rows.filter((r) => r.mandates.length > 0);
  const totalMandates = holders.reduce((s, r) => s + r.mandates.length, 0);
  const sorted = [...pledgers].sort((a, b) => b.activePledges - a.activePledges);
  const topN = Math.max(1, Math.ceil(sorted.length * 0.1));
  const topPledgers = new Set(sorted.slice(0, topN).map((r) => r.profileId));
  const mandatesHeldByTopPledgers = holders.filter((r) => topPledgers.has(r.profileId)).reduce((s, r) => s + r.mandates.length, 0);
  const pledgersHoldingIssuanceAndReview = rows.filter((r) => r.activePledges > 0 && r.mandates.includes("risk_issuance") && r.mandates.includes("review")).length;
  const maxShare = holders.length && totalMandates ? Math.max(...holders.map((r) => r.mandates.length)) / totalMandates : 0;
  return {
    pledgers: pledgers.length,
    mandateHolders: holders.length,
    totalActiveMandates: totalMandates,
    shareOfMandatesHeldByTopTenthOfPledgers: totalMandates ? mandatesHeldByTopPledgers / totalMandates : 0,
    pledgersHoldingIssuanceAndReview,
    largestShareHeldByOneMember: maxShare,
    notes: [
      "Votes are one member, one vote; pledges, contributions and credit never weight a vote or grant a mandate.",
      "A high share of mandates among the largest guarantors is a warning sign of access, return and control coupling; it is not proof.",
      "Concentration of mandates without any return is domination of a different kind and is shown by the largest share held by one member.",
    ],
  };
}

// ---------------------------------------------------------------------------
// §7 Autonomous Science Time Dividend
// ---------------------------------------------------------------------------

export const TIME_CATEGORIES = ["execution", "oversight", "maintenance", "waiting", "training", "replication", "care", "discretionary"] as const;
export type TimeCategory = (typeof TIME_CATEGORIES)[number];
/** Who actually bears the hours. Moving work to someone else does not remove it (§7). */
export const BEARERS = ["self", "paid_staff", "unpaid_participant", "upstream_supplier", "automated"] as const;
export type Bearer = (typeof BEARERS)[number];

export type TimeEntry = { phase: "before" | "after"; category: TimeCategory; bearer: Bearer; hours: number; supportAdequate?: boolean | null; outputRequired?: boolean | null };

/**
 * §7: a time dividend is the observed and protected enlargement of discretionary time with adequate
 * material support, not a productivity target. Necessary work moved to an unpaid participant or an
 * upstream supplier is still work. Released time that must be filled with output is recaptured
 * (Data Immortality Ambition), not freed. Basic protection is never conditional on any of this.
 */
export function timeDividend(entries: TimeEntry[]) {
  const sum = (ph: "before" | "after", f: (e: TimeEntry) => boolean) => entries.filter((e) => e.phase === ph && f(e)).reduce((s, e) => s + e.hours, 0);
  const necessary = (e: TimeEntry) => e.category !== "discretionary";
  const human = (e: TimeEntry) => e.bearer !== "automated";
  const selfNecessaryBefore = sum("before", (e) => necessary(e) && e.bearer === "self");
  const selfNecessaryAfter = sum("after", (e) => necessary(e) && e.bearer === "self");
  const humanNecessaryBefore = sum("before", (e) => necessary(e) && human(e));
  const humanNecessaryAfter = sum("after", (e) => necessary(e) && human(e));
  const shiftedTo = (b: Bearer) => sum("after", (e) => necessary(e) && e.bearer === b) - sum("before", (e) => necessary(e) && e.bearer === b);
  const discBefore = sum("before", (e) => e.category === "discretionary" && e.bearer === "self");
  const protectedAfter = sum("after", (e) => e.category === "discretionary" && e.bearer === "self" && e.supportAdequate === true && e.outputRequired !== true);
  const recaptured = sum("after", (e) => e.category === "discretionary" && e.bearer === "self" && e.outputRequired === true);
  const unsupported = sum("after", (e) => e.category === "discretionary" && e.bearer === "self" && e.supportAdequate !== true && e.outputRequired !== true);
  const notes: string[] = [];
  const toUnpaid = shiftedTo("unpaid_participant"), toSupplier = shiftedTo("upstream_supplier");
  if (toUnpaid > 0) notes.push(`${toUnpaid} h of necessary work moved to unpaid participants: not a reduction of total work.`);
  if (toSupplier > 0) notes.push(`${toSupplier} h of necessary work moved to upstream suppliers: not a reduction of total work.`);
  if (recaptured > 0) notes.push(`${recaptured} h of released time must be filled with output: recaptured, not freed.`);
  if (unsupported > 0) notes.push(`${unsupported} h of discretionary time lack adequate material support and are not counted as dividend.`);
  notes.push("Declining any practice or producing no new content cannot reduce basic entitlement.");
  return {
    ownNecessaryReduction: selfNecessaryBefore - selfNecessaryAfter,
    humanNecessaryReduction: humanNecessaryBefore - humanNecessaryAfter,
    shiftedToUnpaid: Math.max(0, toUnpaid),
    shiftedToSuppliers: Math.max(0, toSupplier),
    discretionaryBefore: discBefore,
    protectedDiscretionaryAfter: protectedAfter,
    recaptured,
    /** Only the protected, supported enlargement counts. Never negative-netted against other gains. */
    dividend: Math.max(0, protectedAfter - discBefore),
    notes,
  };
}

// ---------------------------------------------------------------------------
// §8 Falsification programme: eight gates, reported separately
// ---------------------------------------------------------------------------

export const GATES = ["reach_existence", "science", "delivery", "material_renewal", "refusal_restoration", "authority", "capital_dependence", "method_expiry"] as const;
export type Gate = (typeof GATES)[number];
/** Safety and rights gates: a failure here is never cancelled by gains elsewhere (§8). */
export const MANDATORY_GATES: readonly Gate[] = ["reach_existence", "refusal_restoration", "authority"];
export const GATE_TEXT: Record<Gate, { required: string; defeating: string }> = {
  reach_existence: { required: "Accessible basic support independent of productive participation", defeating: "Unreached cases suppressed, coercive membership or inadequate provision" },
  science: { required: "Each essential operation and independent verification meets the declared floor", defeating: "Unvalidated output, hidden unmet demand, shared failure mistaken for replication" },
  delivery: { required: "An authorised opportunity is actually delivered or replaced", defeating: "Approval without access, expiry before review, displacement concealed" },
  material_renewal: { required: "Resource and financial commitments reconciled over the declared horizon", defeating: "Double commitments, reserve exhaustion, supplier failure, unpaid upkeep" },
  refusal_restoration: { required: "Effective refusal and challenge before, during and after handoff", defeating: "Nominal right with no material route; restoration claimed from records alone" },
  authority: { required: "Affected participants can change a rule and have it enacted with bounded rights", defeating: "Unreviewable executive, captured reviewers, mandatory political conformity" },
  capital_dependence: { required: "Declared RDT/CDT and feature-level evidence, with upstream scope", defeating: "Automated output mistaken for emancipation; domination reclassified as freedom" },
  method_expiry: { required: "A feasible alternative can replace the method without losing protections", defeating: "Institution preserves itself at the expense of its purpose" },
};
export const GATE_STATUSES = ["met", "not_met", "unresolved", "not_observed"] as const;
export type GateStatus = (typeof GATE_STATUSES)[number];

export type GateReport = { gate: Gate; status: GateStatus; created_at: string | Date; helped?: number | null; harmed?: number | null; displaced?: number | null };

/** Latest report per gate. No overall score; a mandatory failure means restricted operation, whatever else holds. */
export function gateSummary(reports: GateReport[]) {
  const per = Object.fromEntries(GATES.map((g) => {
    const xs = reports.filter((r) => r.gate === g).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    const last = xs[xs.length - 1];
    return [g, { status: (last?.status ?? "not_observed") as GateStatus, reports: xs.length, helped: last?.helped ?? null, harmed: last?.harmed ?? null, displaced: last?.displaced ?? null }];
  })) as Record<Gate, { status: GateStatus; reports: number; helped: number | null; harmed: number | null; displaced: number | null }>;
  const failedMandatory = MANDATORY_GATES.filter((g) => per[g].status === "not_met");
  const unmetMandatory = MANDATORY_GATES.filter((g) => per[g].status !== "met");
  return {
    gates: per,
    failedMandatory,
    /** §8: failure of prerequisites requires restricted operation or suspension, not a readiness claim. */
    operation: failedMandatory.length ? "restricted_or_suspended" as const : unmetMandatory.length ? "not_demonstrated" as const : "mandatory_gates_met" as const,
    notes: ["Each gate is reported with its own uncertainty. No gain on one gate cancels a failure of a mandatory safety or rights gate.", "Helped and harmed or displaced counts are reported side by side and never netted."],
  };
}

// ---------------------------------------------------------------------------
// §9 The institution must be capable of expiring
// ---------------------------------------------------------------------------

/** §9: what a superior alternative must retain before the method is retired or transformed. */
export const RETENTION_CRITERIA = ["basic_provision", "research_freedom", "independent_verification", "safe_refusal", "funded_obligations", "rule_revision_power"] as const;
export type RetentionCriterion = (typeof RETENTION_CRITERIA)[number];

export const EXPIRY_STATUSES = ["proposed", "transition", "run_off", "completed", "rejected", "withdrawn"] as const;
export type ExpiryStatus = (typeof EXPIRY_STATUSES)[number];
export const OBLIGATION_STATUSES = ["outstanding", "discharged", "replaced_equivalent", "resolved_by_process"] as const;

export type ExpiryState = {
  status: ExpiryStatus;
  kind: "retire" | "transform" | "replace";
  hasSuccessor: boolean;
  proposalStatus: string | null;
  objectionUntil: string | Date;
  openObjections: number;
  criteria: Partial<Record<RetentionCriterion, { retained: boolean; how: string }>>;
  obligationsDeclared: boolean;
  obligations: { status: (typeof OBLIGATION_STATUSES)[number]; holderAccepted: boolean | null }[];
  retentionPlans: number;
  recourse: { phase: "before" | "during" | "after"; worked: boolean }[];
  runoffFunding: string | null;
  runoffUntil: string | Date | null;
};

/**
 * §9: the next step of an expiry case and what still blocks it. Expiry is not an administrator stopping
 * the service: it needs a collective decision, an objection window, a successor or a stated reason,
 * an inventory of obligations, retained records, funded run-off and a recourse channel tested before,
 * during and after the transfer. Support at the two endpoints alone does not establish continuity (§5).
 */
export function expiryNext(s: ExpiryState, now = new Date()): { next: ExpiryStatus | null; blockers: string[] } {
  const b: string[] = [];
  const worked = (ph: "before" | "during" | "after") => s.recourse.some((r) => r.phase === ph && r.worked);
  if (s.status === "proposed") {
    if (s.proposalStatus !== "adopted") b.push("collective_decision_not_adopted");
    if (new Date(s.objectionUntil) > now) b.push("objection_window_open");
    if (s.openObjections > 0) b.push("objections_unresolved");
    for (const c of RETENTION_CRITERIA) if (!s.criteria[c]?.how?.trim()) b.push(`criterion_unaddressed:${c}`);
    if (s.kind === "replace" && !s.hasSuccessor) b.push("successor_required");
    return { next: b.length ? null : "transition", blockers: b };
  }
  if (s.status === "transition") {
    if (!s.obligationsDeclared) b.push("obligation_inventory_missing");
    if (s.retentionPlans === 0) b.push("record_retention_plan_missing");
    if (!worked("before")) b.push("recourse_untested_before_transfer");
    if (!s.runoffFunding?.trim()) b.push("runoff_unfunded");
    if (!s.runoffUntil) b.push("runoff_period_missing");
    if (s.openObjections > 0) b.push("objections_unresolved");
    return { next: b.length ? null : "run_off", blockers: b };
  }
  if (s.status === "run_off") {
    if (s.obligations.some((o) => o.status === "outstanding")) b.push("obligations_outstanding");
    if (s.obligations.some((o) => o.status === "replaced_equivalent" && o.holderAccepted !== true)) b.push("replacement_not_accepted_by_holder");
    if (!worked("during")) b.push("recourse_untested_during_transfer");
    if (!worked("after")) b.push("recourse_untested_after_transfer");
    if (s.openObjections > 0) b.push("objections_unresolved");
    return { next: b.length ? null : "completed", blockers: b };
  }
  return { next: null, blockers: [] };
}

/** Institution status that follows from an expiry case's status. */
export function institutionStatusFor(caseStatus: ExpiryStatus, kind: "retire" | "transform" | "replace"): "operating" | "transition" | "run_off" | "expired" | "replaced" | null {
  if (caseStatus === "transition") return "transition";
  if (caseStatus === "run_off") return "run_off";
  if (caseStatus === "completed") return kind === "replace" ? "replaced" : kind === "transform" ? "operating" : "expired";
  return null;
}

// ---------------------------------------------------------------------------
// Productive resources: rights are distinct (§4 safeguards; Book III §9 applies them to industry)
// ---------------------------------------------------------------------------

export const RESOURCE_RIGHTS = ["own", "manage", "use", "stop", "repair", "redistribute", "revise_standard"] as const;
export type ResourceRight = (typeof RESOURCE_RIGHTS)[number];
export const RESOURCE_KINDS = ["instrument", "compute", "calibration", "facility", "dataset", "production_line", "financial_pool"] as const;

/** One right never implies another. Owning a resource does not let the owner stop or redistribute it. */
export function hasRight(rights: { right: ResourceRight; holder: string; valid_until: string | Date | null; revoked_at?: string | Date | null }[], holder: string, right: ResourceRight, now = new Date()): boolean {
  return rights.some((r) => r.holder === holder && r.right === right && !r.revoked_at && (!r.valid_until || new Date(r.valid_until) > now));
}
