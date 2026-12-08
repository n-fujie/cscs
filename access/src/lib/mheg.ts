/**
 * Minimum Human-Ethical Guarantee (Book I, "The Minimum Human-Ethical Guarantee" and Schedule C).
 *
 * MHEG is a normative floor for high-impact algorithmic treatment. Its twelve guarantees are required
 * jointly: eleven cannot compensate for the twelfth. A contradicted guarantee defeats the floor for that
 * treatment; an unresolved one leaves it unestablished. Meeting the floor leaves further questions of
 * justice open, and it is not a financial guarantee: a funded placement does not establish it.
 */

export const MHEG_STAGES = ["notice_translation", "evidence_reconsideration", "challenge_remedy"] as const;
export type MhegStage = (typeof MHEG_STAGES)[number];

/** The twelve guarantees in the book's order (condition_no = index + 1), grouped by Schedule C stage. */
export const MHEG_GUARANTEES = [
  { key: "ai_use_notice", stage: "notice_translation" },
  { key: "source_visibility", stage: "notice_translation" },
  { key: "purpose_legitimacy", stage: "notice_translation" },
  { key: "translation_visibility", stage: "notice_translation" },
  { key: "data_access", stage: "evidence_reconsideration" },
  { key: "correction_capacity", stage: "evidence_reconsideration" },
  { key: "epistemic_distributive_validity", stage: "evidence_reconsideration" },
  { key: "reason_access", stage: "evidence_reconsideration" },
  { key: "human_reconsideration", stage: "evidence_reconsideration" },
  { key: "appeal_access", stage: "challenge_remedy" },
  { key: "systemic_challenge", stage: "challenge_remedy" },
  { key: "material_restoration", stage: "challenge_remedy" },
] as const satisfies readonly { key: string; stage: MhegStage }[];
export type MhegGuarantee = (typeof MHEG_GUARANTEES)[number]["key"];

/** Schedule C: three findings. There is no "met by default" and no score. */
export const MHEG_FINDINGS = ["established", "contradicted", "unestablished"] as const;
export type MhegFinding = (typeof MHEG_FINDINGS)[number];

export const MHEG_BASES = ["current_law", "contract", "proposed_norm"] as const;
export const MHEG_DECISION_KINDS = ["screening", "fund_consequential"] as const;

export type FloorVerdict = "not_assessed" | "not_high_impact" | "defeated" | "unestablished" | "established";

/**
 * The floor for one treatment. Not high-impact (or not yet determined) → the floor does not apply / is not
 * assessed. Otherwise conjunctive: any contradicted → defeated; any unestablished → unestablished; only
 * twelve established findings establish it.
 */
export function floorVerdict(highImpact: boolean | null, findings: readonly MhegFinding[]): FloorVerdict {
  if (highImpact === null) return "not_assessed";
  if (!highImpact) return "not_high_impact";
  if (findings.length !== MHEG_GUARANTEES.length) return "unestablished";
  if (findings.includes("contradicted")) return "defeated";
  if (findings.includes("unestablished")) return "unestablished";
  return "established";
}

/** The three dated closing answers. The third may stay open where follow-up is unavailable. */
export const MHEG_CLOSING = ["access", "rule", "next"] as const;
export type MhegClosing = (typeof MHEG_CLOSING)[number];
