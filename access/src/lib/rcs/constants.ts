/**
 * CSCS Research Credit Sharing (RCS): shared vocabularies and governance parameters.
 * Nothing in this module produces a score, rank or composite rating of a person.
 */

export const WORK_KINDS = ["paper", "concept", "theory", "source_code", "experimental_result", "dataset", "mathematical_model", "product_design", "patent_material", "ai_collaboration"] as const;
export const VISIBILITIES = ["private", "members", "public"] as const;
export const RELATIONS = ["builds_on", "cites", "independent_discovery", "refutes", "reproduces", "extends"] as const;
export const CONTRIBUTION_TYPES = ["conceptual", "experimental", "computational", "engineering", "data", "critical", "financial", "infrastructure", "reproduction_verification"] as const;
export const ENTITY_KINDS = ["ai_system", "institution", "funder", "facility"] as const;
export const AI_EXTENTS = ["minor_assistance", "substantial_assistance", "generated_core_content"] as const;
export const EVIDENCE_CLASSES = ["original", "third_party_verification", "party_claim", "ai_inference"] as const;
export const EVIDENCE_KINDS = ["original_hash", "public_record", "doi", "git_commit", "experiment_log", "signature", "timestamp_proof", "testimony", "citation", "license_record"] as const;
export const REQUEST_KINDS = ["reproduction", "authenticity", "contribution_confirmation", "counterevidence"] as const;
export const OUTCOMES = ["supports", "does_not_support", "inconclusive"] as const;
export const DIMENSIONS = ["evidence_integrity", "contribution_verification", "reproducibility", "counterevidence_responsiveness", "collective_reliability", "opportunity_access", "rule_revision_participation"] as const;
export const COMMENT_KINDS = ["objection", "support", "minority_opinion", "impact_note", "response", "comment"] as const;
export const PROPOSAL_KINDS = ["amend", "new", "retire"] as const;

/** MSOI: scales are reported side by side and never summed (see docs/RCS.md §5). */
export const MSOI_SCALES = ["artifact", "contribution", "researcher", "collective", "institutional", "infrastructure", "longitudinal"] as const;
export const DIMENSION_SCALE: Record<(typeof DIMENSIONS)[number], (typeof MSOI_SCALES)[number]> = {
  evidence_integrity: "artifact",
  contribution_verification: "contribution",
  reproducibility: "artifact",
  counterevidence_responsiveness: "researcher",
  collective_reliability: "collective",
  opportunity_access: "infrastructure",
  rule_revision_participation: "institutional",
};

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
