/**
 * CSCS Research Credit Sharing (RCS): shared vocabularies and governance parameters.
 * Nothing in this module produces a score, rank or composite rating of a person.
 */

export const WORK_KINDS = ["paper", "concept", "theory", "source_code", "experimental_result", "dataset", "mathematical_model", "product_design", "patent_material", "ai_collaboration"] as const;
export const VISIBILITIES = ["private", "members", "public"] as const;
export const RELATIONS = ["builds_on", "cites", "independent_discovery", "refutes", "reproduces", "extends"] as const;
export const CONTRIBUTION_TYPES = ["conceptual", "experimental", "computational", "engineering", "data", "critical", "financial", "infrastructure", "reproduction_verification"] as const;
export const ENTITY_KINDS = ["ai_system", "institution", "funder", "facility", "instrument", "autonomous_lab", "compute", "biological_substrate"] as const;
export const AI_EXTENTS = ["minor_assistance", "substantial_assistance", "generated_core_content"] as const;
export const EVIDENCE_CLASSES = ["original", "third_party_verification", "party_claim", "ai_inference"] as const;
export const EVIDENCE_KINDS = ["original_hash", "public_record", "doi", "git_commit", "experiment_log", "signature", "timestamp_proof", "testimony", "citation", "license_record"] as const;
export const REQUEST_KINDS = ["reproduction", "authenticity", "contribution_confirmation", "counterevidence"] as const;
export const OUTCOMES = ["supports", "does_not_support", "inconclusive"] as const;
export const DIMENSIONS = ["evidence_integrity", "contribution_verification", "reproducibility", "counterevidence_responsiveness", "collective_reliability", "opportunity_access", "rule_revision_participation"] as const;
export const COMMENT_KINDS = ["objection", "support", "minority_opinion", "impact_note", "response", "comment"] as const;
export const PROPOSAL_KINDS = ["amend", "new", "retire"] as const;

/**
 * MSOI (Multiscale Operational-Shape Index, Fujie 2026): eleven reference intervals MS0–MS10. They are
 * identifiers, not a rank order, and an optional, removable label: assigning an interval establishes
 * nothing about a relation. Phase 1 used an invented seven-scale list here; that was corrected in Phase 2.
 */
export const MSOI_INTERVALS = ["MS0", "MS1", "MS2", "MS3", "MS4", "MS5", "MS6", "MS7", "MS8", "MS9", "MS10"] as const;
/** The reference interval each credit dimension is about. Labels only: dimensions are never summed within or across intervals. */
export const DIMENSION_SCALE: Record<(typeof DIMENSIONS)[number], (typeof MSOI_INTERVALS)[number]> = {
  evidence_integrity: "MS7",
  contribution_verification: "MS6",
  reproducibility: "MS6",
  counterevidence_responsiveness: "MS6",
  collective_reliability: "MS6",
  opportunity_access: "MS7",
  rule_revision_participation: "MS7",
};

// ---------- Phase 2 vocabularies ----------

/** Holders of causal contributions may be human or not. */
export const NONHUMAN_KINDS = ["ai_system", "instrument", "autonomous_lab", "compute", "biological_substrate", "facility"] as const;
/** Six relations kept apart. Causal contribution implies none of the others. */
export const ATTRIBUTION_RELATIONS = ["causal", "epistemic", "legal_authorship", "responsibility", "ownership", "economic_entitlement"] as const;
/** These four need an applicable law, contract or institutional rule (MSOI §6.1: thick responsibility needs a rule, attribution, control, answerability). */
export const NORMATIVE_RELATIONS = ["legal_authorship", "responsibility", "ownership", "economic_entitlement"] as const;
/** Aspects of a relation between two works, each verified on its own. Similarity alone establishes none of the others. */
export const RELATION_ASPECTS = ["similarity", "priority", "accessibility", "actual_access", "independent_discovery", "causal_dependence", "actual_use"] as const;
/** MSOI claim statuses. A null effect is not missing measurement. */
export const CLAIM_STATUSES = ["supported", "contradicted", "unresolved", "not_observed", "not_applicable"] as const;
/** Ghost-Workerization (Fujie 2026), §5: when data-producing activity takes a labour character. */
export const GHOST_CONDITIONS = ["institutional_capture", "productive_integration", "purpose_asymmetry", "control_deficit", "return_deficit", "bargaining_deficit"] as const;
/** Ghost-Workerization §8.3: A documented, B structural inference, C withheld until more evidence exists. */
export const EVIDENCE_LEVELS = ["A_documented", "B_structural_inference", "C_withheld"] as const;
export const AUDIT_CONCERNS = ["uncredited_use", "appropriation", "contribution_erasure", "exclusion"] as const;
export const AUDIT_ASPECTS = ["similarity", "priority", "accessibility", "actual_access", "independent_discovery", "causal_dependence", "actual_use", "attribution", "return", "exclusion_event"] as const;
export const OPPORTUNITY_KINDS = ["instrument_time", "compute", "dataset_access", "collaboration", "review_slot", "mentoring"] as const;
export const GUARANTEE_KINDS = ["endorsement", "resource", "verification_support"] as const;
/** Book VII §4: T, E, I, D are the feasibility registers; X (actual exclusion) is observed apart. */
export const RDT_AXES = ["technical_substitutability", "economic_incentive", "institutional_authority", "durability", "actual_exclusion"] as const;
export const METRICS = ["reproduction_support_ratio", "independent_verifications_given", "verification_exclusion_ratio", "counterevidence_median_response_days", "confirmed_contributions"] as const;

const DAY = 86_400_000;

/** Governance and validity parameters. Changing them is itself a matter for rule governance. */
export const PARAMS = {
  deliberationDays: 7,
  trialDays: 90,
  adoptedReviewDays: 365,
  adoptedExpiryDays: 730,
  quorumMin: 3,
  quorumShare: 0.2,
  supermajority: 2 / 3,
  maxAffiliationShareOfYes: 0.5,
  /** A credit dimension based on verifications describes a period; it lapses after this. */
  dimensionValidityDays: 3 * 365,
  participationWindowDays: 2 * 365,
  counterevidenceResponseDays: 30,
  /** A verifier's checks of one owner's works beyond this count in the window are not counted as independent. */
  rotationLimit: 3,
  rotationWindowDays: 180,
  reciprocityWindowDays: 365,
  newAccountDays: 14,
  /** "Supported" needs this many independent verifiers from at least this many affiliation groups. */
  supportedMinVerifiers: 2,
  supportedMinGroups: 2,
};

export const days = (n: number) => n * DAY;

/**
 * Parameters that rule governance can change, which rule code governs each, and fixed floors and
 * ceilings that no vote can cross (so a captured majority cannot, for example, let one verifier decide).
 * The application reads the effective value of each (src/lib/rcs/params.ts) when it opens a request,
 * guarantee, audit or opportunity, and stores it with the record: later changes are not applied backwards.
 */
export const GOVERNED: Record<string, { rule: string; min: number; max: number; integer: boolean }> = {
  supportedMinVerifiers: { rule: "VER-1", min: 2, max: 7, integer: true },
  supportedMinGroups: { rule: "VER-1", min: 2, max: 5, integer: true },
  rotationLimit: { rule: "VER-1", min: 1, max: 10, integer: true },
  newAccountDays: { rule: "VER-1", min: 7, max: 120, integer: true },
  counterevidenceResponseDays: { rule: "CREDIT-1", min: 14, max: 120, integer: true },
  dimensionValidityDays: { rule: "CREDIT-1", min: 365, max: 3650, integer: true },
  guaranteeMinGuarantors: { rule: "GUAR-1", min: 2, max: 6, integer: true },
  guaranteeMinGroups: { rule: "GUAR-1", min: 1, max: 4, integer: true },
  guarantorMaxActivePledges: { rule: "GUAR-1", min: 1, max: 10, integer: true },
  guaranteeMaxDays: { rule: "GUAR-1", min: 30, max: 730, integer: true },
  pledgeWithdrawalNoticeDays: { rule: "GUAR-1", min: 7, max: 90, integer: true },
  pauseHoldDays: { rule: "OPP-1", min: 7, max: 365, integer: true },
  reservationHoldDays: { rule: "OPP-1", min: 1, max: 60, integer: true },
  auditMinReviewers: { rule: "AUDIT-1", min: 2, max: 7, integer: true },
  auditRespondentDays: { rule: "AUDIT-1", min: 14, max: 120, integer: true },
};

export const PHASE2_DEFAULTS = {
  guaranteeMinGuarantors: 2,
  guaranteeMinGroups: 2,
  guarantorMaxActivePledges: 3,
  guaranteeMaxDays: 365,
  pledgeWithdrawalNoticeDays: 30,
  pauseHoldDays: 90,
  reservationHoldDays: 14,
  auditMinReviewers: 2,
  auditRespondentDays: 30,
  /** Invitations: a member may issue this many per 30 days, after this many days of membership. */
  invitesPer30Days: 3,
  inviterMinAgeDays: 14,
  inviteValidDays: 14,
  /** Verifier/guarantor links that make a check not independent: invitation within this window. */
  inviteLinkDays: 365,
  coauthorWindowDays: 3 * 365,
};
