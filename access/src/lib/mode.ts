/**
 * Service modes (Phase 10 §8). One switch, CSCS_MODE, picks how this deployment may be used. Each mode
 * names what it allows; a mode whose preconditions are not met is not entered: the deployment runs in
 * the fallback named below and says so on every page and in /api/v1/health.
 *
 *   local_research      one machine, the owner's own research records. Default outside production.
 *   synthetic_demo      public demonstration with fictional data only: every stored row is labelled
 *                       synthetic by the database, housing-screening intake is refused, and the
 *                       simulators answer only research questions.
 *   invite_beta         invitation-only closed beta (Phase 9). Default in production.
 *   public_service      open signup for real use. Needs operator details and a recorded legal review.
 *   regulated_services  finance, payments, real guarantees, brokerage, legal services. Not available in
 *                       this build: those features are refused by the schema until legal review, and no
 *                       setting turns them on.
 *
 * No mode turns on a Legally Disabled feature, and none makes the simulators usable for credit
 * screening or employment decisions.
 */
import { operatorGaps } from "./operator";

export const MODES = ["local_research", "synthetic_demo", "invite_beta", "public_service", "regulated_services"] as const;
export type ServiceMode = (typeof MODES)[number];

export type ModeState = {
  requested: ServiceMode;
  effective: ServiceMode;
  /** Why the requested mode is not in effect; empty when it is. */
  blockers: string[];
};

function requestedMode(): ServiceMode {
  const v = process.env.CSCS_MODE;
  if (v && (MODES as readonly string[]).includes(v)) return v as ServiceMode;
  return process.env.NODE_ENV === "production" ? "invite_beta" : "local_research";
}

export function modeState(): ModeState {
  const requested = requestedMode();
  const blockers: string[] = [];
  if (requested === "regulated_services") {
    blockers.push("Regulated services (finance, payments, real guarantees, brokerage, legal services) are Legally Disabled in this build until legal review; no setting enables them.");
  }
  if (requested === "public_service" || requested === "regulated_services") {
    for (const g of operatorGaps()) blockers.push(`Operator detail missing: ${g}`);
    if (!process.env.CSCS_LEGAL_REVIEW_REF) blockers.push("No legal review is recorded (CSCS_LEGAL_REVIEW_REF).");
  }
  if (requested === "local_research" && process.env.NODE_ENV === "production" && process.env.CSCS_LOCAL_ONLY !== "yes") {
    blockers.push("Local Research Mode in a production build needs CSCS_LOCAL_ONLY=yes (confirming the server is not reachable from the internet).");
  }
  const effective: ServiceMode = blockers.length ? "invite_beta" : requested;
  return { requested, effective, blockers };
}

export const serviceMode = (): ServiceMode => modeState().effective;

/** What the effective mode allows. */
export function modeAllows() {
  const m = serviceMode();
  return {
    mode: m,
    /** Real research records and real housing data may be stored. */
    realData: m !== "synthetic_demo",
    /** Signup without an invitation code. */
    openSignup: m === "synthetic_demo" || m === "public_service",
    /** Housing-screening intake (applicant cases). */
    housingIntake: m !== "synthetic_demo",
    /** Legally Disabled features: never, in any mode of this build. */
    regulated: false as const,
  };
}

/** The value the database session receives (see db.ts and the data_kind trigger in schema.sql). */
export const dbModeSetting = () => serviceMode();

export const SIMULATOR_USE_RESTRICTION =
  "Research simulation with synthetic or stipulated inputs. Not a credit, tenancy, guarantee or employment assessment of any person; must not be used for screening, hiring, dismissal or exclusion.";
