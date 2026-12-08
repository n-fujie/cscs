/**
 * Book VII §5 — Intervention Resistance, Responsibility and Succession. Pure logic, no I/O.
 *
 * The text's decision rules, in the order they appear:
 *
 * 1. An IROS is not "an intervention failed". It is a configuration (interlock, compensating feedback
 *    loop, reserve-funded alternative provider, rule protected against unilateral replacement) that
 *    *demonstrably contributes* to blocking, delaying, raising the cost of or reversing a specified change
 *    under a qualified comparison contract. Failure may instead mean the intervener lacked a usable route.
 *    Resistance to a creator does not establish independence from the power supplier; resistance to a
 *    hostile administrator does not imply that a legitimate correction can be made. No consciousness or
 *    legitimate authority is attributed to the apparatus.
 * 2. The desired profile is differentiated resistance, not maximal resistance: protect a valid obligation
 *    against unilateral deletion while leaving an independently authorised path for correction. Each
 *    protection names target operation, actor or capability, permitted intervention, reference and
 *    challenge, time support, resource cost, outcome, fallback and restoration test. A prior success
 *    expires where its material bearer or intervention regime changes.
 * 3. Causal contribution, warranted attribution, normative answerability, legal liability, benefit,
 *    effective control and remedy are distinct; none is inferred from another. At a transition, register
 *    who could receive a claim, adjudicate it, fund a remedy and enact it before, during and after the
 *    handoff. Support at the two endpoints alone cannot establish continuous support.
 * 4. Evaluator migration must preserve the independent challenge channel, its competence and authority,
 *    the bearer of the claim and the resources required for action. Test a held-out challenge before and
 *    after; record coverage gaps; an old pass does not transfer; the affected body may decline the new
 *    coupling. A signal the successor cannot recognise opens an investigation of a new unit of
 *    individuation — which by itself establishes no person, intention, standing or consciousness.
 * 5. MHEG stays operative: a successor reviewer is not equivalent because it is faster, more accurate on
 *    an inherited score or has richer sensors. Equivalence needs normative authority, effective
 *    contestation, evidence of competence and timely material remedy.
 *
 * Preserving a record of past responsibility is not preserving present capacity or authority: each
 * responsibility record carries the three apart.
 */

export const AGENT_KINDS = ["human", "machine", "composite", "ai_model", "institution", "evaluator_procedure", "node"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];
export const SUCCESSION_KINDS = ["agent", "evaluator", "ai_model", "node", "institution"] as const;
export type SuccessionKind = (typeof SUCCESSION_KINDS)[number];
export const SUCCESSION_STATUSES = ["proposed", "handoff", "completed", "withdrawn"] as const;
export type SuccessionStatus = (typeof SUCCESSION_STATUSES)[number];

/** Each operational shape of the predecessor gets its own record with one of these. */
export const SHAPE_DISPOSITIONS = ["inherited", "not_inherited", "transformed", "unresolved"] as const;
export type ShapeDisposition = (typeof SHAPE_DISPOSITIONS)[number];

export const RESPONSIBILITY_RELATIONS = [
  "causal_contribution", "warranted_attribution", "normative_answerability", "legal_liability", "benefit", "effective_control", "remedy",
] as const;
export type ResponsibilityRelation = (typeof RESPONSIBILITY_RELATIONS)[number];
export const RESPONSIBILITY_DISPOSITIONS = ["inherited", "expired", "not_inherited", "new"] as const;
export type ResponsibilityDisposition = (typeof RESPONSIBILITY_DISPOSITIONS)[number];
export const TRI = ["present", "absent", "unresolved"] as const;
export type Tri = (typeof TRI)[number];

export const PHASES = ["before", "during", "after"] as const;
export type Phase = (typeof PHASES)[number];
/** §5: who could receive a claim, adjudicate it, fund a remedy and enact it. */
export const CAPACITIES = ["receive_claim", "adjudicate", "fund_remedy", "enact"] as const;
export type Capacity = (typeof CAPACITIES)[number];
export const CAPACITY_STATUSES = ["available", "unavailable", "unresolved", "not_observed"] as const;
export type CapacityStatus = (typeof CAPACITY_STATUSES)[number];

export const CHALLENGE_KINDS = ["held_out_challenge", "claim_route", "intervention"] as const;
export const CHALLENGE_OUTCOMES = ["pass", "fail", "not_tested"] as const;
export type ChallengeOutcome = (typeof CHALLENGE_OUTCOMES)[number];

/** §5 + Book I MHEG: what a heterogeneous successor reviewer must show. Speed, inherited-score accuracy and sensors are not on the list. */
export const EQUIVALENCE_CONDITIONS = ["normative_authority", "effective_contestation", "competence_evidence", "timely_material_remedy"] as const;
export type EquivalenceCondition = (typeof EQUIVALENCE_CONDITIONS)[number];
export const NOT_GROUNDS_FOR_EQUIVALENCE = ["faster", "more_accurate_on_inherited_score", "richer_sensors"] as const;

export const PROTECTION_MECHANISMS = ["interlock", "compensating_feedback", "reserve_alternative_provider", "protected_rule"] as const;
export const RESISTANCE_MODES = ["passive_protection", "active_compensation", "adaptation", "criterion_revision"] as const;
export const PROTECTION_FIELDS = [
  "targetOperation", "actorCapability", "permittedIntervention", "referenceChallenge", "timeSupport", "resourceCost", "outcome", "fallback", "restorationTest",
] as const;
export type ProtectionField = (typeof PROTECTION_FIELDS)[number];

// ---------------------------------------------------------------------------
// 1. IROS finding
// ---------------------------------------------------------------------------

export type IrosInput = {
  interventionFailed: boolean;
  comparisonContract: string | null;          // the qualified comparison
  contribution: "supported" | "contradicted" | "unresolved"; // demonstrated contribution to blocking/delaying/raising cost/reversing
  intervenerHadRoute: boolean | null;         // did the intervener have a usable route at all?
};
export type IrosStatus = "established" | "not_established" | "route_missing" | "unresolved";

export function irosFinding(x: IrosInput): { status: IrosStatus; reasons: string[]; notInferred: string[] } {
  const reasons: string[] = [];
  const notInferred = [
    "Resistance to a creator does not establish independence from the power supplier.",
    "Resistance to a hostile administrator does not imply that a legitimate correction can be made.",
    "No consciousness or legitimate authority is attributed to the apparatus.",
  ];
  if (!x.comparisonContract?.trim()) return { status: "unresolved", reasons: ["no_qualified_comparison_contract"], notInferred };
  if (x.intervenerHadRoute === false) {
    // §5: failure may indicate that the intervener lacked a usable route.
    return { status: "route_missing", reasons: ["intervener_lacked_usable_route"], notInferred };
  }
  if (x.intervenerHadRoute === null) reasons.push("intervener_route_unobserved");
  if (x.contribution === "supported" && x.intervenerHadRoute === true) return { status: "established", reasons, notInferred };
  if (x.contribution === "contradicted") return { status: "not_established", reasons: [...reasons, "contribution_contradicted"], notInferred };
  if (x.interventionFailed && x.contribution !== "supported") reasons.push("failure_alone_is_not_resistance");
  return { status: "unresolved", reasons, notInferred };
}

// ---------------------------------------------------------------------------
// 2. Protection specification, correction path and expiry of a prior success
// ---------------------------------------------------------------------------

export type ProtectionSpec = Partial<Record<ProtectionField, string | null>> & { correctionPath?: string | null };

export function protectionProblems(p: ProtectionSpec): string[] {
  const out: string[] = PROTECTION_FIELDS.filter((f) => !p[f]?.trim()).map((f) => `missing_${f}`);
  // "A ledger that cannot be changed is not a constitution that can revise its own admission rules."
  if (!p.correctionPath?.trim()) out.push("no_independent_correction_path");
  return out;
}

/** A prior success expires where its material bearer or intervention regime changes. */
export function protectionExpiry(recorded: { bearer: string; regime: string }, current: { bearer: string; regime: string }): { expired: boolean; reason: string | null } {
  const b = recorded.bearer.trim() !== current.bearer.trim(), r = recorded.regime.trim() !== current.regime.trim();
  if (b && r) return { expired: true, reason: "bearer_and_regime_changed" };
  if (b) return { expired: true, reason: "material_bearer_changed" };
  if (r) return { expired: true, reason: "intervention_regime_changed" };
  return { expired: false, reason: null };
}

// ---------------------------------------------------------------------------
// 3. Responsibility relations and continuity of support across the handoff
// ---------------------------------------------------------------------------

/** No relation is inferred from another (causal involvement ≠ guilt, liability or remedy). */
export function inferRelation(from: ResponsibilityRelation, to: ResponsibilityRelation): { allowed: boolean; reason: string } {
  return from === to ? { allowed: true, reason: "same_relation" } : { allowed: false, reason: `${from}_does_not_establish_${to}` };
}

export type ResponsibilityRecord = {
  relation: ResponsibilityRelation; holder: string; phase: Phase; disposition: ResponsibilityDisposition;
  recordPreserved: boolean; currentCapacity: Tri; authority: Tri; evidence?: string | null; reason?: string | null;
};

export function responsibilityProblems(r: ResponsibilityRecord): string[] {
  const p: string[] = [];
  if (r.disposition === "expired" && !r.reason?.trim()) p.push("expiry_needs_reason");
  if (r.disposition === "expired" && !r.recordPreserved) p.push("expired_relation_keeps_its_record");
  if (r.disposition === "expired" && r.currentCapacity === "present") p.push("expired_relation_cannot_hold_current_capacity");
  if ((r.disposition === "inherited" || r.disposition === "new") && !r.evidence?.trim()) p.push("evidence_required");
  if (r.disposition === "not_inherited" && !r.reason?.trim()) p.push("reason_required");
  return p;
}

/**
 * Per relation: is the past record kept, and is there a present holder with capacity and authority?
 * The two are reported apart: a preserved record never counts as present capacity.
 */
export function responsibilityReading(rs: ResponsibilityRecord[]) {
  return RESPONSIBILITY_RELATIONS.map((relation) => {
    const mine = rs.filter((r) => r.relation === relation);
    const after = mine.filter((r) => r.phase === "after" && r.disposition !== "expired");
    return {
      relation,
      records: mine.length,
      recordPreserved: mine.some((r) => r.recordPreserved),
      currentHolders: [...new Set(after.filter((r) => r.currentCapacity === "present").map((r) => r.holder))],
      withAuthority: [...new Set(after.filter((r) => r.currentCapacity === "present" && r.authority === "present").map((r) => r.holder))],
      expired: mine.filter((r) => r.disposition === "expired").length,
      // A record with no present holder is the case §5 warns about.
      recordWithoutCapacity: mine.some((r) => r.recordPreserved) && !after.some((r) => r.currentCapacity === "present"),
    };
  });
}

export type CapacityCheck = { phase: Phase; capacity: Capacity; holder: string; status: CapacityStatus };

/** Continuous support requires availability before, during and after; endpoints alone are flagged. */
export function continuityReading(checks: CapacityCheck[]) {
  return CAPACITIES.map((capacity) => {
    const by = Object.fromEntries(PHASES.map((ph) => {
      const cs = checks.filter((c) => c.capacity === capacity && c.phase === ph);
      const st: CapacityStatus = cs.some((c) => c.status === "available") ? "available"
        : cs.some((c) => c.status === "unavailable") ? "unavailable" : cs.some((c) => c.status === "unresolved") ? "unresolved" : "not_observed";
      return [ph, st];
    })) as Record<Phase, CapacityStatus>;
    const verdict = by.before === "available" && by.during === "available" && by.after === "available" ? "continuous"
      : by.before === "available" && by.after === "available" ? (by.during === "unavailable" ? "lapsed_during_handoff" : "endpoints_only_not_continuous")
      : by.after === "available" ? "available_after_only" : by.after === "unavailable" ? "lost_after_succession" : "unresolved";
    return { capacity, ...by, verdict };
  });
}

// ---------------------------------------------------------------------------
// 4–5. Evaluator migration gate and MHEG equivalence
// ---------------------------------------------------------------------------

export type MigrationInput = {
  kind: SuccessionKind;
  challenges: { phase: Phase; kind: (typeof CHALLENGE_KINDS)[number]; outcome: ChallengeOutcome }[];
  criteria: { coverageGaps: string | null; oldPassTransfers: boolean }[];
  capacities: CapacityCheck[];
  equivalence: { condition: EquivalenceCondition; status: "met" | "not_met" | "unresolved"; ground?: string | null }[];
  shapes: { disposition: ShapeDisposition }[];
  responsibility: ResponsibilityRecord[];
  individuationOpen: number;
};

export function migrationGate(m: MigrationInput): { adoptable: boolean; blockers: string[]; notes: string[] } {
  const blockers: string[] = [], notes: string[] = [];
  const evaluatorLike = m.kind === "evaluator" || m.kind === "ai_model";
  const held = (ph: Phase) => m.challenges.filter((c) => c.kind === "held_out_challenge" && c.phase === ph);
  if (evaluatorLike) {
    for (const ph of ["before", "after"] as const) {
      const hs = held(ph);
      if (!hs.length || hs.every((c) => c.outcome === "not_tested")) blockers.push(`held_out_challenge_${ph}_not_tested`);
      else if (hs.some((c) => c.outcome === "fail")) blockers.push(`held_out_challenge_${ph}_failed`);
    }
    if (!m.criteria.length) blockers.push("criteria_change_not_recorded");
    if (m.criteria.some((c) => !c.coverageGaps?.trim())) blockers.push("coverage_gaps_not_declared");
    for (const cond of EQUIVALENCE_CONDITIONS) {
      const e = m.equivalence.find((x) => x.condition === cond);
      if (!e || e.status !== "met") blockers.push(`mheg_${cond}_not_met`);
    }
  }
  if (m.criteria.some((c) => c.oldPassTransfers)) blockers.push("old_pass_cannot_transfer");
  // The challenge channel, its authority, the claim bearer and the resources: all four capacities after.
  const cont = continuityReading(m.capacities);
  for (const c of cont) {
    if (c.after !== "available") blockers.push(`after_${c.capacity}_${c.after}`);
    if (c.verdict === "endpoints_only_not_continuous" || c.verdict === "lapsed_during_handoff") notes.push(`${c.capacity}: ${c.verdict}`);
  }
  if (!m.shapes.length) blockers.push("operational_shapes_not_dispositioned");
  if (m.shapes.some((s) => s.disposition === "unresolved")) notes.push("unresolved_shapes_remain");
  if (!m.responsibility.length) blockers.push("responsibility_relations_not_dispositioned");
  for (const r of m.responsibility) for (const p of responsibilityProblems(r)) blockers.push(`responsibility_${r.relation}_${p}`);
  if (m.individuationOpen > 0) notes.push("individuation_investigation_open");
  notes.push("An old pass is never carried over; the successor is tested on its own criteria.", "The affected body may decline the new coupling; a decline keeps an alternative route.");
  return { adoptable: blockers.length === 0, blockers: [...new Set(blockers)], notes };
}

/** Grounds that never establish equivalence. Returns a problem if someone offers them as the ground. */
export function equivalenceGroundProblems(ground: string | null | undefined): string[] {
  const g = (ground ?? "").toLowerCase();
  return NOT_GROUNDS_FOR_EQUIVALENCE.filter((k) => g.includes(k.replace(/_/g, " ")) || g.includes(k)).map((k) => `not_a_ground_${k}`);
}

export function successionNext(status: SuccessionStatus, to: SuccessionStatus, gate: { adoptable: boolean; blockers: string[] }): string[] {
  const allowed: Record<SuccessionStatus, SuccessionStatus[]> = { proposed: ["handoff", "withdrawn"], handoff: ["completed", "withdrawn"], completed: [], withdrawn: [] };
  if (!allowed[status].includes(to)) return [`cannot_move_${status}_to_${to}`];
  if (to === "completed" && !gate.adoptable) return gate.blockers;
  return [];
}
