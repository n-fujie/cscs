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

// ---- input validation. The web build validates request bodies with its schemas before these functions run;
// the app has no such layer, so the same limits are applied here. Nothing is coerced or clamped silently:
// an input outside its range is refused with a message naming the field.
class InputError extends Error {}
const need = (c: unknown, msg: string): void => { if (!c) throw new InputError(msg); };
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const oneOf = <T extends string>(v: unknown, xs: readonly T[], name: string): T => { need(typeof v === "string" && (xs as readonly string[]).includes(v), `${name} must be one of: ${xs.join(", ")}`); return v as T; };
const int = (v: unknown, lo: number, hi: number, name: string, dflt?: number): number => {
  if (v === undefined && dflt !== undefined) return dflt;
  need(Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi, `${name} must be an integer from ${lo} to ${hi}`);
  return v as number;
};
const num = (v: unknown, lo: number, hi: number, name: string): number => { need(typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi, `${name} must be a number from ${lo} to ${hi}`); return v as number; };
const list = (v: unknown, name: string, max: number, min = 0): unknown[] => { need(Array.isArray(v) && v.length >= min && v.length <= max, `${name} must be a list of ${min} to ${max} items`); return v as unknown[]; };
const objs = (v: unknown, name: string, max: number, dflt?: unknown[]): Record<string, unknown>[] => {
  if (v === undefined && dflt) return dflt as Record<string, unknown>[];
  const xs = list(v, name, max); xs.forEach((x, i) => need(isObj(x), `${name}[${i}] must be an object`)); return xs as Record<string, unknown>[];
};
const str = (v: unknown, name: string, nullable = false): void => need(typeof v === "string" || (nullable && (v === null || v === undefined)), `${name} must be text${nullable ? " or null" : ""}`);
const bool = (v: unknown, name: string, nullable = false): void => need(typeof v === "boolean" || (nullable && v === null), `${name} must be true or false${nullable ? " or null" : ""}`);
const date = (v: unknown, name: string): void => need(typeof v === "string" && !Number.isNaN(new Date(v).getTime()), `${name} must be a date (YYYY-MM-DD)`);
const seedRange = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * Bounds for the Book II simulator. The web defaults are 400 researchers, 24 periods, 12 seeds. With 800 × 48 × 12 the
 * run took 138 s in JavaScriptCore without JIT on an M1 (apps on iOS get no JIT), so the app stops at 400 × 36 × 12.
 */
const RCS_LIMITS: Record<string, [number, number, boolean]> = { researchers: [20, 400, true], periods: [4, 36, true], groups: [1, 12, true], tenure: [1, 48, true], delegates: [1, 50, true], committeeSize: [1, 50, true], guarantorAcquaintances: [1, 50, true] };
function rcsConfig(a: Record<string, unknown>) {
  const c = a.config === undefined ? {} : a.config;
  need(isObj(c), "config must be an object");
  if (a.ablation !== undefined) bool(a.ablation, "ablation");
  const cfg = c as Record<string, unknown>;
  for (const [k, v] of Object.entries(cfg)) {
    need(k in rcsSim.DEFAULT_CONFIG, `config.${k} is not a parameter of the simulator`);
    if (k === "seeds") {
      const xs = list(v, "config.seeds", 12, 1); xs.forEach((x, i) => int(x, 0, 1_000_000, `config.seeds[${i}]`));
      need(new Set(xs).size === xs.length, "config.seeds must not repeat");
    } else if (k in RCS_LIMITS) { const [lo, hi] = RCS_LIMITS[k]; int(v, lo, hi, `config.${k}`); }
    else {
      const d = (rcsSim.DEFAULT_CONFIG as Record<string, unknown>)[k];
      if (typeof d === "number") num(v, -1e6, 1e6, `config.${k}`);
      else if (typeof d === "string") need(typeof v === "string", `config.${k} must be text`);
      else if (isObj(d)) { need(isObj(v), `config.${k} must be an object`); for (const [kk, vv] of Object.entries(v as object)) { need(kk in d, `config.${k}.${kk} is not a parameter`); num(vv, -1e6, 1e6, `config.${k}.${kk}`); } }
    }
  }
  return { ...rcsSim.DEFAULT_CONFIG, ...cfg } as rcsSim.SimConfig;
}
function wdtParams(a: Record<string, unknown>) {
  const three = (v: unknown, name: string) => { const xs = list(v, name, 3, 3); xs.forEach((x, i) => num(x, 0, 1, `${name}[${i}]`)); };
  three(a.a, "a"); if (a.weights !== undefined) three(a.weights, "weights");
  num(a.wage, 0, 1e6, "wage"); num(a.decay, 0, 1, "decay"); num(a.renewal, 0, 1, "renewal"); num(a.transition, 0, 1e6, "transition");
  if (a.floor !== undefined) num(a.floor, 0, 1, "floor");
  return a as unknown as wdt.WdtParams;
}
function relation(a: Record<string, unknown>) {
  str(a.fromShape, "fromShape"); str(a.toShape, "toShape");
  for (const k of ["fromMs", "toMs"]) list(a[k], k, 11).forEach((x, i) => str(x, `${k}[${i}]`));
  oneOf(a.kind, msoi.BRIDGE_KINDS, "kind"); oneOf(a.status, msoi.BRIDGE_STATUSES, "status");
  for (const k of ["coupling", "changeTest", "rival", "addressDomain"]) str(a[k], k, true);
  if (a.fiveS !== undefined) need(isObj(a.fiveS), "fiveS must be an object");
  if (a.clocks !== undefined) need(isObj(a.clocks), "clocks must be an object");
  if (a.losses !== undefined) list(a.losses, "losses", 20).forEach((x, i) => str(x, `losses[${i}]`));
  return a as unknown as msoi.ShapeRelation;
}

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
  "msoi.relation": { kind: "check", source: "Book VI §4, Book IV §5.1", run: (a) => { const r = relation(a); return { problems: msoi.relationProblems(r), hypothetical: msoi.relationIsHypothetical(r) }; } },
  "constitution.conversion": { kind: "check", source: "Book VII non-conversion", run: (a) => { oneOf(a.from, constitution.REGISTERS, "from"); oneOf(a.to, constitution.REGISTERS, "to"); str(a.kind, "kind"); return constitution.checkConversion(a.from as never, a.to as never, a.kind as string); } },
  "constitution.threshold": { kind: "check", source: "Book VII §4 (RDT / WDT / CDT)", run: (a) => {
    const kind = oneOf(a.kind, constitution.THRESHOLD_KINDS, "kind"); const scope = a.scope === undefined ? "local" : oneOf(a.scope, ["local", "wider"] as const, "scope");
    const fs = objs(a.findings, "findings", 500, []); fs.forEach((f, i) => { str(f.register, `findings[${i}].register`); str(f.disposition, `findings[${i}].disposition`); date(f.created_at, `findings[${i}].created_at`); });
    return constitution.evaluateThreshold(kind, scope, fs as never);
  } },
  "constitution.rdtCdt": { kind: "check", source: "Book VII §4", run: (a) => { bool(a.rdt, "rdt"); bool(a.cdt, "cdt"); return { reading: constitution.interpretRdtCdt(a.rdt as boolean, a.cdt as boolean) }; } },
  "constitution.timeDividend": { kind: "check", source: "Book VII §7 (time dividend)", run: (a) => {
    const es = objs(a.entries, "entries", 1000, []); es.forEach((e, i) => { oneOf(e.phase, ["before", "after"] as const, `entries[${i}].phase`); str(e.category, `entries[${i}].category`); str(e.bearer, `entries[${i}].bearer`); num(e.hours, 0, 100_000, `entries[${i}].hours`); });
    return constitution.timeDividend(es as never);
  } },
  "constitution.gates": { kind: "check", source: "Book VII (collective governance gates)", run: (a) => {
    const rs = objs(a.reports, "reports", 1000, []); rs.forEach((r, i) => { str(r.gate, `reports[${i}].gate`); str(r.status, `reports[${i}].status`); date(r.created_at, `reports[${i}].created_at`); for (const k of ["helped", "harmed", "displaced"]) if (r[k] !== undefined && r[k] !== null) num(r[k], 0, 1e9, `reports[${i}].${k}`); });
    return constitution.gateSummary(rs as never);
  } },
  "constitution.expiry": { kind: "check", source: "Book VII §9 (institutional expiry)", run: (a) => {
    const st = a as unknown as constitution.ExpiryState;
    if (!st || !st.status || !st.kind || !Array.isArray(st.recourse) || !Array.isArray(st.obligations) || typeof st.criteria !== "object") throw new InputError("expiry_state_incomplete: status, kind, recourse, obligations and criteria are required");
    const r = constitution.expiryNext(st);
    return { ...r, retentionCriteria: constitution.RETENTION_CRITERIA, institutionStatusIfAdvanced: r.next ? constitution.institutionStatusFor(r.next, st.kind) : null };
  } },
  "iros.finding": { kind: "check", source: "IROS", run: (a) => { bool(a.interventionFailed, "interventionFailed"); str(a.comparisonContract, "comparisonContract", true); oneOf(a.contribution, ["supported", "contradicted", "unresolved"] as const, "contribution"); bool(a.intervenerHadRoute, "intervenerHadRoute", true); return iros.irosFinding(a as never); } },
  "iros.migrationGate": { kind: "check", source: "IROS succession", run: (a) => {
    oneOf(a.kind, iros.SUCCESSION_KINDS, "kind");
    for (const k of ["challenges", "criteria", "capacities", "equivalence", "shapes", "responsibility"]) objs(a[k], k, 200);
    int(a.individuationOpen, 0, 1_000_000, "individuationOpen");
    return iros.migrationGate(a as never);
  } },
  "wdt.compute": { kind: "check", source: "Book III §2 (WDT)", run: (a) => wdt.wdtCompute(wdtParams(a)), aggregate: { terminate: "net present value of the strategy that ends the production line (Book III §2), not a dismissal" } },

  // ---- research simulations (offline, deterministic in their seeds)
  "rcs.simulate": { kind: "research_simulation", source: "Book II mechanism comparison", run: (a) => rcsSim.simulate(rcsConfig(a), "none", { ablation: a.ablation === true, placebo: false, ruleMethods: false, allocation: false }) },
  "integration.compare": { kind: "research_simulation", source: "Book VII §8 (synthetic comparison; a research design, not a completed experiment)", run: (a) => integration.compare(integration.DEFAULT_PARAMS, integration.seedList(int(a.seeds, 1, 16, "seeds", 4))), aggregate: { workerDiscards: "count of discarded contributions in a synthetic population, not a decision about anyone" } },
  "recourse.panel1": { kind: "research_simulation", source: "Recourse After Approval §3–§7 (independent reimplementation)", run: (a) => recourse.panel(seedRange(int(a.seeds, 1, 16, "seeds", 1))) },
  "recourse.panel2": { kind: "research_simulation", source: "Recourse After Approval §8–§12 (independent reimplementation)", run: (a) => {
    const ps = a.profiles === undefined ? ["ideal", "joint_stress"] : list(a.profiles, "profiles", panel2.PROFILES.length, 1).map((p, i) => oneOf(p, panel2.PROFILES, `profiles[${i}]`));
    need(new Set(ps).size === ps.length, "profiles must not repeat");
    const r = panel2.secondPanel(seedRange(int(a.seeds, 1, 8, "seeds", 1)), ps as never); return { ...r, book: panel2.PANEL2_BOOK };
  } },
  "recourse.sixCase": { kind: "research_simulation", source: "Book I §15 illustrative pilot", run: () => recourse.sixCase() },
  "guarantee.simulate": { kind: "research_simulation", source: "Book I reserve model (not a real guarantee)", run: (a) => { try { guarantee.validate(a as never); } catch (e) { throw new InputError((e as Error).message); } return guarantee.simulate(a as never); } }, // bounds are guarantee/sim.ts's own
  "rsrs.accounting": { kind: "research_simulation", source: "Book V §12 Table 2", run: () => rsrs.accountingModel() },
  "rsrs.compare": { kind: "research_simulation", source: "Book V §12 (scheduler policies on a keyed instance)", run: (a) => rsrs.compare(rsrs.benchmarkInstance(int(a.seed, 1, 1_000_000, "seed", 1))) },
  "wdt.studyOne": { kind: "research_simulation", source: "Book III §11.2 Study I", run: () => ({ result: wdt.studyOne(), printed: wdt.STUDY_I_EXPECTED }) },
  "protection.studyA": { kind: "research_simulation", source: "Book IV §8 Study A", run: () => protection.studyA() },
};

/** A copy without the named aggregate keys, for the guard only; the result itself is returned whole. */
function withoutKeys(x: unknown, drop: Set<string>): unknown {
  if (!drop.size || !x || typeof x !== "object") return x;
  if (Array.isArray(x)) return x.map((v) => withoutKeys(v, drop));
  return Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([k]) => !drop.has(k)).map(([k, v]) => [k, withoutKeys(v, drop)]));
}

const MAX_ARGS = 256 * 1024;

/** Path of the first number that is not finite (JSON would silently turn it into null), or null. */
function nonFinite(x: unknown, path = "result"): string | null {
  if (typeof x === "number") return Number.isFinite(x) ? null : path;
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) { const p = nonFinite(x[i], `${path}[${i}]`); if (p) return p; } return null; }
  if (x && typeof x === "object") { for (const [k, v] of Object.entries(x)) { const p = nonFinite(v, `${path}.${k}`); if (p) return p; } }
  return null;
}

function execute(op: string, argsJson: string): Record<string, unknown> {
  const o = OPS[op];
  if (!o) return { ok: false, op, error: "unknown_op" };
  try {
    if ((argsJson ?? "").length > MAX_ARGS) throw new InputError(`the input is larger than ${MAX_ARGS / 1024} KB`);
    let args: unknown;
    try { args = JSON.parse(argsJson || "{}"); } catch { throw new InputError("the input is not valid JSON"); }
    need(isObj(args), "the input must be a JSON object");
    const bad = nonFinite(args, "input"); need(!bad, `${bad} is not a finite number`);
    const result = o.run(args as Record<string, unknown>);
    const nf = nonFinite(result); if (nf) throw new Error(`non_finite_result at ${nf}`);
    assertNoPersonDecision(withoutKeys(result, new Set(Object.keys(o.aggregate ?? {}))));
    return { ok: true, op, kind: o.kind, source: o.source, engine: ENGINE_VERSION, result };
  } catch (e) {
    if (e instanceof InputError) return { ok: false, op, error: `invalid_input: ${e.message}` };
    // Anything else is a defect or a refused result (person-decision guard, non-finite value), not the user's input.
    return { ok: false, op, error: `engine_error: ${String((e as Error)?.message ?? e)}` };
  }
}

export function run(op: string, argsJson = "{}"): string {
  return JSON.stringify(execute(op, argsJson));
}

/** JSON with object keys sorted at every level: the same text in V8 and JavaScriptCore when the numbers agree. */
function stable(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(stable).join(",")}]`;
  if (x && typeof x === "object") return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${stable((x as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(x) ?? "null";
}
/** Canonical text of a run, used by the tests to compare Node (V8) with JavaScriptCore number for number. */
export function canonical(op: string, argsJson = "{}"): string {
  return stable(execute(op, argsJson));
}
