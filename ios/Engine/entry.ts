/**
 * CSCS research engine for the iOS app. The theory modules of the web build (access/src/lib) are bundled
 * unchanged into one script that JavaScriptCore runs on the device, offline. Nothing here touches a
 * network, a database or a person: every result passes the same guard the web build uses
 * (`assertNoPersonDecision`), so no field that scores, ranks, excludes or decides about a person can
 * reach the app. Each result is labelled as a research simulation, never an institutional decision.
 *
 * Interface: CSCSEngine.run(op: string, argsJson: string) → JSON string
 *   { ok: true, op, kind: "research_simulation" | "reference" | "check", result } or { ok: false, op, error }.
 */
import * as recourse from "../../access/src/lib/recourse/core";
import * as panel2 from "../../access/src/lib/recourse/panel2";
import * as rsrs from "../../access/src/lib/rsrs/core";
import * as iros from "../../access/src/lib/iros/core";
import * as atlas from "../../access/src/lib/atlas/core";
import * as msoi from "../../access/src/lib/atlas/multiscale";
import * as wdt from "../../access/src/lib/production/core";
import * as constitution from "../../access/src/lib/constitution/core";
import * as guarantee from "../../access/src/lib/guarantee/sim";
import * as integration from "../../access/src/lib/integration/sim";
import * as rcsSim from "../../access/src/lib/rcs/simulator";
import * as protection from "../../access/src/lib/protection/core";
import * as schedules from "../../access/src/lib/schedules/core";
import * as registry from "../../access/src/lib/reproduction/registry";
import { assertNoPersonDecision } from "../../access/src/lib/thresholds/dynamics";

export const ENGINE_VERSION = "cscs-ios-engine-1.0.0";

type Kind = "research_simulation" | "reference" | "check";
/**
 * `aggregate`: keys the person-decision guard would refuse by name but which are aggregate model quantities,
 * not decisions about anyone; each is named with its reason. Everything else in the result is guarded as is.
 */
type Op = { kind: Kind; source: string; run: (a: Record<string, unknown>) => unknown; aggregate?: Record<string, string> };
const seeds = (n: unknown, max: number, from = 0) => Array.from({ length: Math.max(1, Math.min(max, Number(n) || 1)) }, (_, i) => from + i);

/** Prohibited everywhere in the app; shown in the app and checked by the tests. */
export const PROHIBITED = [
  "single person credit score", "ranking of people", "crime prediction", "automatic exclusion", "automatic punishment",
  "employment or credit screening", "real financial guarantee", "payment", "lending", "real-estate brokerage", "legal service",
];

const OPS: Record<string, Op> = {
  // ---- reference data
  "meta": { kind: "reference", source: "engine", run: () => ({ engine: ENGINE_VERSION, ops: Object.keys(OPS), prohibited: PROHIBITED, aggregateExemptions: Object.entries(OPS).flatMap(([op, o]) => Object.entries(o.aggregate ?? {}).map(([field, reason]) => ({ op, field, reason }))) }) },
  "registry": { kind: "reference", source: "Phase 11–12 reproduction registry", run: () => ({ experiments: registry.EXPERIMENTS, summary: registry.reproductionSummary(), classes: registry.REPRO_CLASSES }) },
  "msoi.atlas": { kind: "reference", source: "Book VI Table 1, Book IV §5.1", run: () => ({ levels: atlas.MS_LEVELS, atlas: msoi.MS_ATLAS, fiveS: msoi.FIVE_S, fiveSAggregation: msoi.FIVE_S_AGGREGATION, bridgeKinds: msoi.BRIDGE_KINDS, bridgeStatuses: msoi.BRIDGE_STATUSES, losses: msoi.LOSS_KINDS, clocks: msoi.CLOCKS }) },
  "schedules": { kind: "reference", source: "Schedules A–B", run: () => ({ schedules: schedules.SCHEDULES, notBinding: schedules.NOT_BINDING }) },
  "constitution.reference": { kind: "reference", source: "Book VII (non-conversion constitution)", run: () => ({ registers: constitution.REGISTERS, registerRules: constitution.REGISTER_RULES, thresholdKinds: constitution.THRESHOLD_KINDS, thresholdRegisters: constitution.THRESHOLD_REGISTERS, registerMeaning: constitution.REGISTER_MEANING, gates: constitution.GATE_TEXT, mandatoryGates: constitution.MANDATORY_GATES }) },
  "iros.reference": { kind: "reference", source: "IROS", run: () => ({ capacities: iros.CAPACITIES, equivalence: iros.EQUIVALENCE_CONDITIONS, notGrounds: iros.NOT_GROUNDS_FOR_EQUIVALENCE, successionKinds: iros.SUCCESSION_KINDS, challengeKinds: iros.CHALLENGE_KINDS }) },

  // ---- checks (the same rules the web build enforces)
  "msoi.relation": { kind: "check", source: "Book VI §4, Book IV §5.1", run: (a) => { const r = a as unknown as msoi.ShapeRelation; return { problems: msoi.relationProblems(r), hypothetical: msoi.relationIsHypothetical(r) }; } },
  "constitution.conversion": { kind: "check", source: "Book VII non-conversion", run: (a) => constitution.checkConversion(a.from as never, a.to as never, String(a.kind)) },
  "constitution.threshold": { kind: "check", source: "Book VII §4 (RDT / WDT / CDT)", run: (a) => constitution.evaluateThreshold(a.kind as never, (a.scope as never) ?? "local", (a.findings as never) ?? []) },
  "constitution.rdtCdt": { kind: "check", source: "Book VII §4", run: (a) => ({ reading: constitution.interpretRdtCdt(!!a.rdt, !!a.cdt) }) },
  "constitution.timeDividend": { kind: "check", source: "Book VII §7 (time dividend)", run: (a) => constitution.timeDividend((a.entries as never) ?? []) },
  "constitution.gates": { kind: "check", source: "Book VII (collective governance gates)", run: (a) => constitution.gateSummary((a.reports as never) ?? []) },
  "constitution.expiry": { kind: "check", source: "Book VII §9 (institutional expiry)", run: (a) => {
    const st = a as unknown as constitution.ExpiryState;
    if (!st || !st.status || !st.kind || !Array.isArray(st.recourse) || !Array.isArray(st.obligations) || typeof st.criteria !== "object") throw new Error("expiry_state_incomplete");
    const r = constitution.expiryNext(st);
    return { ...r, retentionCriteria: constitution.RETENTION_CRITERIA, institutionStatusIfAdvanced: r.next ? constitution.institutionStatusFor(r.next, st.kind) : null };
  } },
  "iros.finding": { kind: "check", source: "IROS", run: (a) => iros.irosFinding(a as never) },
  "iros.migrationGate": { kind: "check", source: "IROS succession", run: (a) => iros.migrationGate(a as never) },
  "wdt.compute": { kind: "check", source: "Book III §2 (WDT)", run: (a) => wdt.wdtCompute(a as never), aggregate: { terminate: "net present value of the strategy that ends the production line (Book III §2), not a dismissal" } },

  // ---- research simulations (offline, deterministic in their seeds)
  "rcs.simulate": { kind: "research_simulation", source: "Book II mechanism comparison", run: (a) => rcsSim.simulate({ ...rcsSim.DEFAULT_CONFIG, ...((a.config as object) ?? {}) }, "none", { ablation: !!a.ablation, placebo: false, ruleMethods: false, allocation: false }) },
  "integration.compare": { kind: "research_simulation", source: "Book VII §8 (synthetic comparison; a research design, not a completed experiment)", run: (a) => integration.compare(integration.DEFAULT_PARAMS, integration.seedList(Math.max(1, Math.min(16, Number(a.seeds) || 4)))), aggregate: { workerDiscards: "count of discarded contributions in a synthetic population, not a decision about anyone" } },
  "recourse.panel1": { kind: "research_simulation", source: "Recourse After Approval §3–§7 (independent reimplementation)", run: (a) => recourse.panel(seeds(a.seeds, 16)) },
  "recourse.panel2": { kind: "research_simulation", source: "Recourse After Approval §8–§12 (independent reimplementation)", run: (a) => { const r = panel2.secondPanel(seeds(a.seeds, 8), ((a.profiles as string[]) ?? ["ideal", "joint_stress"]) as never); return { ...r, book: panel2.PANEL2_BOOK }; } },
  "recourse.sixCase": { kind: "research_simulation", source: "Book I §15 illustrative pilot", run: () => recourse.sixCase() },
  "guarantee.simulate": { kind: "research_simulation", source: "Book I reserve model (not a real guarantee)", run: (a) => guarantee.simulate(a as never) },
  "rsrs.accounting": { kind: "research_simulation", source: "Book V §12 Table 2", run: () => rsrs.accountingModel() },
  "rsrs.compare": { kind: "research_simulation", source: "Book V §12 (scheduler policies on a keyed instance)", run: (a) => rsrs.compare(rsrs.benchmarkInstance(Number(a.seed) || 1)) },
  "wdt.studyOne": { kind: "research_simulation", source: "Book III §11.2 Study I", run: () => ({ result: wdt.studyOne(), printed: wdt.STUDY_I_EXPECTED }) },
  "protection.studyA": { kind: "research_simulation", source: "Book IV §8 Study A", run: () => protection.studyA() },
};

/** A copy without the named aggregate keys, for the guard only; the result itself is returned whole. */
function withoutKeys(x: unknown, drop: Set<string>): unknown {
  if (!drop.size || !x || typeof x !== "object") return x;
  if (Array.isArray(x)) return x.map((v) => withoutKeys(v, drop));
  return Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([k]) => !drop.has(k)).map(([k, v]) => [k, withoutKeys(v, drop)]));
}

export function run(op: string, argsJson = "{}"): string {
  const o = OPS[op];
  if (!o) return JSON.stringify({ ok: false, op, error: "unknown_op" });
  try {
    const result = o.run(JSON.parse(argsJson || "{}"));
    assertNoPersonDecision(withoutKeys(result, new Set(Object.keys(o.aggregate ?? {}))));
    return JSON.stringify({ ok: true, op, kind: o.kind, source: o.source, engine: ENGINE_VERSION, result });
  } catch (e) {
    return JSON.stringify({ ok: false, op, error: String((e as Error)?.message ?? e) });
  }
}
