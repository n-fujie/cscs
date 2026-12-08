/**
 * Phase 11 §4 — MS0–MS10 as relations between operational shapes, the formal Five-S contract, the
 * twenty-feature register with its observation conditions, and cross-substrate comparison.
 *
 * Sources (wording paraphrased, never extended silently):
 *  - Book VI §3–§5 (Table 1 MS atlas, Table 2 COS-FP register), §9 (cross-substrate), §10 (no-cloning),
 *    §12 limits; Book IV §5.1–§5.2 (Five-S and typed bridges, five statuses, seven losses);
 *    Introduction (five clocks); Book VII §3 (MSOI use rules).
 *  - Anything the original does not state is marked `source: "hypothetical"` and shown as such.
 */

import { MS_LEVELS, FEATURES, FEATURE_SCOPE, HYPOTHETICAL_UNLESS_DOCUMENTED, type Feature, type MsLevel } from "./core";

export type Src = "original" | "hypothetical";

// ---------------------------------------------------------------- Table 1 (Book VI §4) and Book IV names

export const MS_ATLAS: Record<MsLevel, { name: string; operation: string; evidence: string; defeater: string }> = {
  MS0: { name: "Elementary-process", operation: "photon generation, spin transition, qubit measurement; access to preparation and control", evidence: "state/preparation records, calibration, intervention trace", defeater: "withdraw authority or apparatus separately; a particle is not a commodity by nature" },
  MS1: { name: "Atomic–molecular", operation: "charge transfer, reaction, deposition; fabrication and material access", evidence: "assays, recipes, supplier rights, reproducible substitution", defeater: "test whether a different material preserves the operation" },
  MS2: { name: "Component", operation: "qubit, transducer, cell, transistor; licensing and repair", evidence: "component performance, replacement route, enforceable terms", defeater: "loss or replacement of a part does not itself prove a social transformation" },
  MS3: { name: "Local coupling", operation: "gate, synaptic coupling, control pulse; interface and calibration restrictions", evidence: "gate/circuit traces, control permissions, authorised alternate calibration", defeater: "distinguish electrical failure from imposed denial" },
  MS4: { name: "Composite system", operation: "error-correction loop, network, tissue or subsystem; objective selection and maintenance", evidence: "validated functional traces, resource costs, rule interventions", defeater: "compare changed error control with unchanged governance" },
  MS5: { name: "Individual integrated system", operation: "researcher body, robot, integrated computer; substitution and access to one's extended body", evidence: "matched task withdrawal and restoration, apparatus access, maintenance and consent", defeater: "distinguish functional replacement from embodied expulsion" },
  MS6: { name: "Inter-system coupling", operation: "data exchange, command transfer, remote service; pricing, credentials and denial", evidence: "request/response, contracts, payments, verified route changes", defeater: "distinguish a failed link from an access veto" },
  MS7: { name: "Collective/institutional", operation: "allocation, contracts, claims, admission and reinvestment", evidence: "cash and rights records, actual decisions, rule-revision tests", defeater: "establish the return requirement and its relation to continued reproduction" },
  MS8: { name: "Large composite system", operation: "industry, energy, supply chains, regional computation", evidence: "multi-actor accounts, capacity, repair and ownership dependencies", defeater: "trace an apparent local escape to upstream bottlenecks" },
  MS9: { name: "Celestial scale", operation: "planetary material and energy throughput, planetary research infrastructure", evidence: "resource, access and transport records", defeater: "distinguish physical constraints from jurisdiction and property; no capital predicate for stellar activity" },
  MS10: { name: "Intercelestial/cosmic", operation: "interplanetary communication, sample transfer, hypothetical distributed research bodies", evidence: "actual control and transfer traces or explicitly stipulated scenarios", defeater: "compare local vs remote authority under signal delay; no extraterrestrial capitalism is presumed" },
};

// ---------------------------------------------------------------- Five-S (formal) and its MSOI mapping

/** Book IV §5.1 is the formal statement; Book VI §3 restates it for extracted features. */
export const FIVE_S = {
  scale: { bookIV: "observational granularity", bookVI: "specifies addresses", msoi: "the MS interval(s) of each end of a relation; overlapping assignments allowed, no metric between labels" },
  size: { bookIV: "extent or magnitude", bookVI: "reach of the operation", msoi: "extent of the operation at that address, with unit" },
  speed: { bookIV: "occurrence, processing, action and recovery rates", bookVI: "distinguishes generation, response and expiry", msoi: "rates bound to the five clocks; generation, response and expiry kept apart" },
  structure: { bookIV: "organization and permissions", bookVI: "specifies the dependencies", msoi: "dependencies and permissions; links to qa_dependencies at the same address" },
  sensitivity: { bookIV: "detection limits, perturbation and uncertainty", bookVI: "which perturbations matter", msoi: "detection limit and the perturbation tested; required before a supported/contradicted status" },
} as const;
export const FIVE_S_KEYS = Object.keys(FIVE_S) as (keyof typeof FIVE_S)[];
/** "The dimensions need not be commensurable" (Book VI §3): never summed, averaged or ranked. */
export const FIVE_S_AGGREGATION = "forbidden" as const;
/** Introduction: acquisition, event, decision, intervention and recovery clocks remain distinct. */
export const CLOCKS = ["acquisition", "event", "decision", "intervention", "recovery"] as const;

// ---------------------------------------------------------------- typed bridges (Book IV §5.1–5.2)

export const BRIDGE_KINDS = ["constitution", "signal_transmission", "causal_contribution", "representation", "normative_qualification", "institutional_execution"] as const;
export const BRIDGE_STATUSES = ["supported", "contradicted", "unresolved", "not_observed", "not_applicable"] as const;
export const LOSS_KINDS = ["acquisition", "representational", "temporal", "resolution", "relational_omission", "access_restriction", "replay_deficit"] as const;

const msIndex = (m: string) => MS_LEVELS.indexOf(m as MsLevel);
const PHYSICAL = (m: string) => msIndex(m) >= 0 && msIndex(m) <= 4;

export type ShapeRelation = {
  fromShape: string; fromMs: string[]; toShape: string; toMs: string[];
  kind: (typeof BRIDGE_KINDS)[number]; status: (typeof BRIDGE_STATUSES)[number];
  coupling?: string | null;          // how the coupling is effected (Book VI §4: "recording how the relevant coupling is effected")
  changeTest?: string | null;        // "what happens when it is changed"
  rival?: string | null;             // the rival explanation considered
  fiveS?: Partial<Record<keyof typeof FIVE_S, string>>;
  addressDomain?: string | null;
  clocks?: Partial<Record<(typeof CLOCKS)[number], string>>;
  losses?: string[];
  documented?: boolean;              // MS9/MS10: actual institutions and effects independently documented
};

/**
 * Problems that refuse a relation record. Missing evidence never becomes a negative finding: an
 * unresolved or not_observed relation needs nothing beyond its ends.
 */
export function relationProblems(r: ShapeRelation): string[] {
  const p: string[] = [];
  if (!r.fromMs.length || !r.toMs.length) p.push("ms_address_required");
  for (const m of [...r.fromMs, ...r.toMs]) if (msIndex(m) < 0) p.push("unknown_ms_address");
  if (r.status === "supported" || r.status === "contradicted") {
    if (!r.coupling?.trim()) p.push("coupling_record_required");
    if (!r.changeTest?.trim()) p.push("change_test_required");
    if (!r.rival?.trim()) p.push("rival_explanation_required");
    if (!r.fiveS?.sensitivity?.trim()) p.push("sensitivity_required");
    if (!r.addressDomain?.trim()) p.push("address_domain_required");
  }
  // Book VI §4: "A social rule cannot be deduced from a microphysical state; conversely, a contract cannot
  // establish the operation of a quantum circuit." Inference-type bridges across that gap are refused.
  const physToRule = r.fromMs.every(PHYSICAL) && r.toMs.some((m) => msIndex(m) >= 7) && r.kind === "normative_qualification";
  const ruleToPhys = r.fromMs.every((m) => msIndex(m) >= 7) && r.toMs.every(PHYSICAL) && r.kind === "constitution";
  if (physToRule) p.push("social_rule_not_deducible_from_microphysical_state");
  if (ruleToPhys) p.push("contract_does_not_constitute_physical_operation");
  if ((r.losses ?? []).some((l) => !(LOSS_KINDS as readonly string[]).includes(l))) p.push("unknown_loss_kind");
  return [...new Set(p)];
}

/** Book VI §4: MS9–MS10 cases are hypothetical unless institutions and effects are independently documented. */
export function relationIsHypothetical(r: Pick<ShapeRelation, "fromMs" | "toMs" | "documented">) {
  return [...r.fromMs, ...r.toMs].some((m) => (HYPOTHETICAL_UNLESS_DOCUMENTED as readonly string[]).includes(m)) && !r.documented;
}

/** A chain of relations is supported only if every link is; one unresolved link leaves the chain unresolved. */
export function chainReading(links: Pick<ShapeRelation, "status">[]) {
  if (!links.length) return "unresolved";
  if (links.some((l) => l.status === "contradicted")) return "contradicted_link";
  if (links.every((l) => l.status === "supported")) return "supported_link_by_link";
  return "unresolved";
}

// ---------------------------------------------------------------- Table 2 register with observation conditions

export type RegisterEntry = {
  feature: Feature; target: string; evidence: string; scope: string;
  scale: { ms: MsLevel[]; source: Src }; interval: { text: string; source: Src }; transplant: { text: string; source: Src };
};
const T2: Record<Feature, [string, string]> = {
  C01: ["Exclusive control", "same qualified request, difference in executable access authority and feasible exit"],
  C02: ["Commodification", "delivery conditional on exchange; compare a sale with public cost reimbursement"],
  C03: ["Monetary mediation", "trace transfers between distinct accounts"],
  C04: ["Labour-power commodification", "contract, capacity sold, payment and control of work"],
  C05: ["Surplus-value appropriation", "historically grounded value-form and labour analysis; separate from accounting margin"],
  C06: ["Valorisation compulsion", "reject a feasible service solely for missing a minimum return"],
  C07: ["Competitive accumulation", "observe competitive threat, changed reinvestment and reproduction"],
  C08: ["Expanded accumulation", "realised private receipts finance an increment in future capacity"],
  C09: ["Producer–means separation", "producer cannot access or amend means used for own operation"],
  C10: ["Access restriction", "compare equivalent requests and trace effective refusal"],
  C11: ["Score capture", "hold merit, safety and finance constant; vary assigned score"],
  C12: ["Extraction/transplantation", "provenance, copied operation and independent replay after withdrawal"],
  C13: ["Externalised reproduction cost", "matched total burden, payer changed; follow upstream resources"],
  C14: ["Released-time recapture", "account for necessary, reassigned and discretionary time"],
  C15: ["Dependency reproduction", "observe active relation at successive intervals and trace renewal"],
  C16: ["Evaluation-rule monopoly", "attempt a consequential authorised change; verify enactment"],
  C17: ["Refusal/revision asymmetry", "separate accepted request, material stop and actual rule change"],
  C18: ["Successor inheritance", "compare pre/post handoff and test rule continuity"],
  C19: ["Cogito-free reproduction", "remove designated human decision/research roles and retest circuit"],
  C20: ["Cross-substrate transfer", "re-realise bounded task and test dependency profile in a new medium"],
};
/**
 * The original assigns no MS address, time interval or transplant condition per feature, except where noted.
 * These are this build's working hypotheses and are labelled so. The general condition is original (§3):
 * "Cross-substrate equivalence is always relative to a task, evidence, disturbances and a time interval."
 */
const HYP_MS: Record<Feature, MsLevel[]> = {
  C01: ["MS6", "MS7"], C02: ["MS6", "MS7"], C03: ["MS7"], C04: ["MS5", "MS7"], C05: ["MS7", "MS8"], C06: ["MS7"], C07: ["MS7", "MS8"],
  C08: ["MS7", "MS8"], C09: ["MS5", "MS7"], C10: ["MS6", "MS7"], C11: ["MS7"], C12: ["MS2", "MS4", "MS6"], C13: ["MS7", "MS8"],
  C14: ["MS5", "MS7"], C15: ["MS7"], C16: ["MS7"], C17: ["MS4", "MS7"], C18: ["MS4", "MS5", "MS7"], C19: ["MS5", "MS7"], C20: ["MS2", "MS3", "MS4"],
};
const ORIGINAL_INTERVAL: Partial<Record<Feature, string>> = {
  C15: "successive intervals (main model: three consecutive operating cycles)",
  C18: "before and after each handoff (Experiment T: handoffs with the first eight cycles shared)",
  C06: "operating cycles of the main model",
  C10: "operating cycles of the main model",
};
const ORIGINAL_TRANSPLANT: Partial<Record<Feature, string>> = {
  C20: "re-realise the bounded task in the new medium and test its dependency profile; software-level carrier comparison is not hardware migration",
  C18: "carry or amend the control and return rules across the handoff; a change of interface alone does not transfer a social relation",
  C12: "independent replay after withdrawal of the source; classical copying, known-state preparation, quantum state transfer and reimplementation are different operations (no-cloning)",
  C19: "remove the designated human role, substitute an equivalent controller, and retest the circuit; consciousness itself is not tested",
};
export const FEATURE_REGISTER: RegisterEntry[] = FEATURES.map((f) => ({
  feature: f, target: T2[f][0], evidence: T2[f][1], scope: FEATURE_SCOPE[f],
  scale: { ms: HYP_MS[f], source: "hypothetical" },
  interval: ORIGINAL_INTERVAL[f] ? { text: ORIGINAL_INTERVAL[f]!, source: "original" } : { text: "declare per claim (task-relative)", source: "hypothetical" },
  transplant: ORIGINAL_TRANSPLANT[f] ? { text: ORIGINAL_TRANSPLANT[f]!, source: "original" } : { text: "same task, evidence, disturbances and time interval in both media (§3 general condition)", source: "hypothetical" },
}));

// ---------------------------------------------------------------- cross-substrate comparison

export const SUBSTRATES = ["quantum", "classical", "neuromorphic", "biological"] as const;
export type Substrate = (typeof SUBSTRATES)[number];
/** How a run was realised. Hardware runs are reported by the user with device evidence; this build executes none. */
export const EXECUTIONS = ["hardware_reported", "classical_simulation", "software_circuit", "not_executed"] as const;
export const SUBSTRATE_OUTCOMES = ["retained", "transformed", "expired", "unresolved"] as const;

export type SubstrateRun = {
  feature: string; task: string; substrate: Substrate; execution: (typeof EXECUTIONS)[number]; outcome: (typeof SUBSTRATE_OUTCOMES)[number];
  interval: string; disturbances: string; evidence?: string | null; deviceEvidence?: string | null; ethicsReference?: string | null;
  previousPositive?: string | null; rivalsExcluded?: string[];
};

export function substrateRunProblems(r: SubstrateRun): string[] {
  const p: string[] = [];
  if (r.outcome !== "unresolved" && !r.evidence?.trim()) p.push("evidence_required");
  if (r.execution === "not_executed" && r.outcome !== "unresolved") p.push("not_executed_must_stay_unresolved");
  if (r.execution === "hardware_reported" && !r.deviceEvidence?.trim()) p.push("device_evidence_required");
  // Book VI §6: the spiking bank is a software circuit, not neuromorphic hardware; a classical simulation of
  // a quantum circuit is not a quantum run. Each is recorded as what it is.
  if (r.execution === "software_circuit" && r.substrate === "quantum") p.push("quantum_software_is_classical_simulation");
  if (r.execution === "classical_simulation" && r.substrate === "classical") p.push("classical_runs_are_software_circuit");
  // Bodily and research participation is voluntary; biological runs need a recorded ethics approval and are never executed here.
  if (r.substrate === "biological" && r.execution !== "not_executed" && !r.ethicsReference?.trim()) p.push("ethics_reference_required");
  if (r.substrate === "biological" && (r.execution === "classical_simulation" || r.execution === "software_circuit")) p.push("biological_model_is_not_a_biological_run");
  if (r.outcome === "expired") {
    if (!r.previousPositive?.trim()) p.push("previous_positive_required");
    const rv = new Set(r.rivalsExcluded ?? []);
    if (!["invisibility", "inactivity", "displacement"].every((x) => rv.has(x))) p.push("expiry_rivals_required");
  }
  return [...new Set(p)];
}

/** Labels for display: never "quantum experiment" unless hardware evidence is recorded. */
export function executionLabel(r: Pick<SubstrateRun, "substrate" | "execution">) {
  if (r.execution === "hardware_reported") return `${r.substrate} hardware (reported with device evidence; not verified by this build)`;
  if (r.execution === "classical_simulation") return `classical simulation of ${r.substrate}`;
  if (r.execution === "software_circuit") return r.substrate === "neuromorphic" ? "software spiking circuit (not neuromorphic hardware)" : `${r.substrate} software`;
  return "not executed";
}

/**
 * Compares retention, transformation and expiry across substrates for one feature and task. Runs are
 * comparable only under the same interval and disturbances (§3); others are listed as incomparable.
 */
export function substrateComparison(runs: SubstrateRun[]) {
  const groups = new Map<string, SubstrateRun[]>();
  for (const r of runs) { const k = `${r.feature}|${r.task}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  return [...groups.values()].map((rs) => {
    const ref = rs[0];
    const comparable = rs.filter((r) => r.interval === ref.interval && r.disturbances === ref.disturbances);
    const incomparable = rs.filter((r) => !comparable.includes(r));
    const bySubstrate = Object.fromEntries(SUBSTRATES.map((s) => {
      const of = comparable.filter((r) => r.substrate === s);
      return [s, of.length ? { outcomes: of.map((r) => r.outcome), executions: [...new Set(of.map((r) => executionLabel(r)))] } : { outcomes: ["unresolved"], executions: ["no record (not a negative finding)"] }];
    }));
    const quantumHardware = comparable.some((r) => r.substrate === "quantum" && r.execution === "hardware_reported");
    return {
      feature: ref.feature, task: ref.task, interval: ref.interval, disturbances: ref.disturbances, bySubstrate,
      incomparable: incomparable.map((r) => ({ substrate: r.substrate, interval: r.interval, disturbances: r.disturbances })),
      quantumHardware, notes: [
        ...(quantumHardware ? [] : ["no quantum hardware run recorded: any quantum entry is a classical simulation or absent"]),
        "equivalence holds only for this task, evidence, disturbance set and interval",
      ],
    };
  });
}
