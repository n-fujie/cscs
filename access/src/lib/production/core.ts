/**
 * Book III — The Political Economy of Autonomous Production (pure logic, no I/O).
 *
 * Everything here is a constructed diagnostic. Nothing ranks, scores or selects a person, and nothing
 * here is used to decide an employment relation or to exclude a worker. WDT names the ending or
 * restriction of a relation, never the worth of a person (§5.1).
 */
import { RESOURCE_RIGHTS, type ResourceRight } from "@/lib/constitution/core";

// ---------------------------------------------------------------------------
// §5 Worker Discard Threshold: finite technical and economic comparison
// ---------------------------------------------------------------------------

export const WDT_FUNCTIONS = ["execution", "verification", "maintenance"] as const;
export type WdtFunction = (typeof WDT_FUNCTIONS)[number];
/** §5.2: the portion of each function dependent on the cohort (w_j). */
export const WDT_WEIGHTS = [0.55, 0.45, 0.4] as const;
export const WDT_FLOOR = 0.95;
export const WDT_HORIZON = 5;
/** f = 1, 0.5, 0: retention, reassignment/partial retention, termination. Constructed strategies, not advice. */
export const STRATEGIES = [1, 0.5, 0] as const;

export type WdtParams = {
  a: [number, number, number];
  weights?: [number, number, number];
  wage: number;
  decay: number;
  renewal: number;
  transition: number;
  floor?: number;
};

/** q_j(t,f) = 1 − w_j(1−f)(1−a_j(t)); a_j(t+1) = a(1−d) + u(f)[1 − a(1−d)], u(f) = 1 − (1−r)(1−0.12f). */
export function wdtTrajectory(p: WdtParams, f: number, horizon = WDT_HORIZON): number[][] {
  const w = p.weights ?? WDT_WEIGHTS;
  const u = 1 - (1 - p.renewal) * (1 - 0.12 * f);
  let a = [...p.a];
  const out: number[][] = [];
  for (let t = 0; t < horizon; t++) {
    out.push(a.map((aj, j) => 1 - w[j] * (1 - f) * (1 - aj)));
    a = a.map((aj) => aj * (1 - p.decay) + u * (1 - aj * (1 - p.decay)));
  }
  return out;
}

/** NPV(f) = Σ_{t=0..4} {100 min_j q_j − 45 − w f − 5(1−f) − 1[t=0] k(1−f)} / 1.04^t. Invented units, not prices or profit. */
export function wdtNpv(p: WdtParams, f: number): number {
  return wdtTrajectory(p, f).reduce(
    (s, q, t) => s + (100 * Math.min(...q) - 45 - p.wage * f - 5 * (1 - f) - (t === 0 ? p.transition * (1 - f) : 0)) / 1.04 ** t, 0);
}

export type WdtComputed = {
  /** T: every function acceptable immediately after withdrawal (f = 0). */
  T: boolean;
  /** E: termination outperforms both tested alternatives on the declared monetary account. */
  E: boolean;
  /** D: the floor holds in every cycle of the horizon. */
  D: boolean;
  q0: number[];
  qMin: number[];
  npv: Record<"retain" | "partial" | "terminate", number>;
  /** The mean passes the floor while a critical function fails (§11.2). */
  maskedBottleneck: boolean;
  failingFunctions: WdtFunction[];
};

export function wdtCompute(p: WdtParams): WdtComputed {
  const floor = p.floor ?? WDT_FLOOR;
  const traj = wdtTrajectory(p, 0);
  const q0 = traj[0];
  const T = q0.every((x) => x >= floor);
  const D = traj.every((row) => row.every((x) => x >= floor));
  const npv = { retain: wdtNpv(p, 1), partial: wdtNpv(p, 0.5), terminate: wdtNpv(p, 0) };
  const E = npv.terminate > Math.max(npv.retain, npv.partial);
  const mean = q0.reduce((s, x) => s + x, 0) / q0.length;
  return {
    T, E, D, q0,
    qMin: WDT_FUNCTIONS.map((_, j) => Math.min(...traj.map((r) => r[j]))),
    npv,
    maskedBottleneck: mean >= floor && !T,
    failingFunctions: WDT_FUNCTIONS.filter((_, j) => q0[j] < floor),
  };
}

/** P and WDE are never computed: they are recorded from independent evidence, apart from T, E and D. */
export const OBS_DISPOSITIONS = ["warranted", "contradicted", "unresolved"] as const;
export type ObsDisposition = (typeof OBS_DISPOSITIONS)[number];
export type ApartState = ObsDisposition | "not_observed";

export type WdtVerdict = {
  computed: { T: boolean; E: boolean; D: boolean };
  P: ApartState;
  WDE: ApartState;
  /** WDT* = T ∧ E ∧ P ∧ D. WDE is not a conjunct; neither implies the other. */
  compound: "established" | "not_established" | "open";
  notes: string[];
};

export function wdtVerdict(c: Pick<WdtComputed, "T" | "E" | "D" | "maskedBottleneck">, P: ApartState, WDE: ApartState): WdtVerdict {
  const notes: string[] = ["diagnostic_only", "wde_apart"];
  if (c.maskedBottleneck) notes.push("masked_bottleneck");
  if (P === "not_observed" || P === "unresolved") notes.push("p_open");
  let compound: WdtVerdict["compound"];
  if (!c.T || !c.E || !c.D || P === "contradicted") compound = "not_established";
  else if (P === "warranted") compound = "established";
  else compound = "open";
  if (compound === "established" && WDE !== "warranted") notes.push("compound_without_wde");
  if (WDE === "warranted" && compound !== "established") notes.push("wde_without_compound");
  return { computed: { T: c.T, E: c.E, D: c.D }, P, WDE, compound, notes };
}

/** §11.2 Study I: 4 × 3 × 2^5 = 384 constructed worlds. P and WDE are crossed as independent stipulated flags. */
export const STUDY_I_PROFILES: [number, number, number][] = [[0.98, 0.45, 0.35], [0.97, 0.94, 0.9], [0.995, 0.99, 0.98], [0.995, 0.995, 0.82]];

export function studyOne() {
  const c = { worlds: 0, T: 0, E: 0, P: 0, D: 0, compound: 0, WDE: 0, wdeWithoutCompound: 0, compoundWithoutWde: 0, maskedBottleneck: 0 };
  for (const a of STUDY_I_PROFILES) for (const wage of [8, 18, 32]) for (const decay of [0.01, 0.09]) for (const renewal of [0, 0.12])
    for (const transition of [2, 25]) for (const P of [false, true]) for (const WDE of [false, true]) {
      const r = wdtCompute({ a, wage, decay, renewal, transition });
      const X = r.T && r.E && P && r.D;
      c.worlds++; c.T += +r.T; c.E += +r.E; c.P += +P; c.D += +r.D; c.compound += +X; c.WDE += +WDE;
      c.wdeWithoutCompound += +(WDE && !X); c.compoundWithoutWde += +(X && !WDE); c.maskedBottleneck += +r.maskedBottleneck;
    }
  return c;
}

/** The book's Table (§11.2). Reproduced exactly by studyOne(). */
export const STUDY_I_EXPECTED = { worlds: 384, T: 192, E: 176, P: 192, D: 72, compound: 28, WDE: 192, wdeWithoutCompound: 178, compoundWithoutWde: 14, maskedBottleneck: 96 } as const;

/** §5.2: the disconnection pair (D_F, D_G) is reported as a pair; a difference alone hides the relation. */
export function disconnectionReading(dF: number, dG: number): "asymmetric_cohort" | "asymmetric_factory" | "mutual_low" | "mutual_high" | "mixed" {
  const lo = 0.2, hi = 0.5;
  if (dF < lo && dG >= hi) return "asymmetric_cohort";
  if (dG < lo && dF >= hi) return "asymmetric_factory";
  if (dF < lo && dG < lo) return "mutual_low";
  if (dF >= hi && dG >= hi) return "mutual_high";
  return "mixed";
}

// ---------------------------------------------------------------------------
// §2.6 Capital-form predicates: separately classified, never a capital score
// ---------------------------------------------------------------------------

export const CAPITAL_PREDICATES = ["wage_purchase", "living_labour", "commodity_mediation", "monetary_self_expansion", "property_exclusion", "control_of_renewal"] as const;
export type CapitalPredicate = (typeof CAPITAL_PREDICATES)[number];
export const CONFIGURATIONS = ["automation_within_capitalism", "rent_dependent", "nonhuman_labour", "nonmonetary_domination"] as const;
export type Configuration = (typeof CONFIGURATIONS)[number];

/**
 * A provisional reading of §2.6: which candidate transformations remain compatible with the recorded
 * predicates. Several can coexist in one economy; none is a score and none is a verdict on persons.
 * "consistent": every required predicate is warranted; "excluded": one is contradicted; otherwise "open".
 */
const CONFIG_REQUIRES: Record<Configuration, Partial<Record<CapitalPredicate, ObsDisposition>>> = {
  automation_within_capitalism: { wage_purchase: "warranted", commodity_mediation: "warranted", monetary_self_expansion: "warranted" },
  rent_dependent: { property_exclusion: "warranted", commodity_mediation: "warranted", living_labour: "contradicted" },
  nonhuman_labour: { wage_purchase: "contradicted", living_labour: "contradicted", control_of_renewal: "warranted" },
  nonmonetary_domination: { commodity_mediation: "contradicted", property_exclusion: "warranted" },
};
export const CONFIG_REQUIREMENTS = CONFIG_REQUIRES;

export function capitalReading(states: Partial<Record<CapitalPredicate, ApartState>>) {
  const predicates = Object.fromEntries(CAPITAL_PREDICATES.map((p) => [p, states[p] ?? "not_observed"])) as Record<CapitalPredicate, ApartState>;
  const configurations = Object.fromEntries(CONFIGURATIONS.map((c) => {
    const req = Object.entries(CONFIG_REQUIRES[c]) as [CapitalPredicate, ObsDisposition][];
    const opposite = (d: ObsDisposition) => (d === "warranted" ? "contradicted" : "warranted");
    if (req.some(([p, d]) => predicates[p] === opposite(d))) return [c, "excluded"];
    if (req.every(([p, d]) => predicates[p] === d)) return [c, "consistent"];
    return [c, "open"];
  })) as Record<Configuration, "consistent" | "excluded" | "open">;
  return { predicates, configurations };
}

// ---------------------------------------------------------------------------
// §4.1 Industrial evidence registers, §9.4 relation ledger, §9.5 class-formation registers
// ---------------------------------------------------------------------------

export const FAMILIES = {
  evidence: ["work_organisation", "capture", "productive_integration", "contribution", "terms_rights", "substitution", "relation_change", "collective_power"],
  capital: CAPITAL_PREDICATES as unknown as string[],
  relation: ["asset_access", "wage_dependence", "output_claims", "interrupt_revise", "renewal_responsibility"],
  formation: ["S", "A", "M", "E", "R"],
  wdt_apart: ["P", "WDE"],
} as const satisfies Record<string, readonly string[]>;
export type Family = keyof typeof FAMILIES;
export const FAMILY_KEYS = Object.keys(FAMILIES) as Family[];
export const ALL_REGISTERS = [...new Set(Object.values(FAMILIES).flat())];

export function registerBelongs(family: string, register: string): boolean {
  return family in FAMILIES && (FAMILIES[family as Family] as readonly string[]).includes(register);
}

export type Observation = { family: string; register: string; disposition: ObsDisposition; created_at: string | Date };

/** Latest observation per register in one family. Not observed is not a negative finding. */
export function latestStates(obs: Observation[], family: Family): Record<string, ApartState> {
  return Object.fromEntries((FAMILIES[family] as readonly string[]).map((r) => {
    const xs = obs.filter((o) => o.family === family && o.register === r).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    return [r, xs.length ? xs[xs.length - 1].disposition : "not_observed"];
  }));
}

/** §4.2: causal participation and actual relation change are two axes, observed independently. */
export function selfSubstitution(obs: Observation[]) {
  const s = latestStates(obs, "evidence");
  const participation = s.contribution, relationChange = s.relation_change;
  const reading =
    participation === "warranted" && relationChange === "warranted" ? "both_axes"
    : participation === "warranted" ? "participation_only"
    : relationChange === "warranted" ? "relation_change_only"
    : "neither_established";
  return { participation, relationChange, reading };
}

// ---------------------------------------------------------------------------
// §9.3 Rights over a production line: each action needs its own right
// ---------------------------------------------------------------------------

export const LINE_ACTIONS = ["use", "stop", "resume", "repair", "redistribute", "revise_standard"] as const;
export type LineAction = (typeof LINE_ACTIONS)[number];
/** Owning a line confers none of these by itself (Book VII hasRight). */
export const ACTION_RIGHT: Record<LineAction, ResourceRight> = {
  use: "use", stop: "stop", resume: "stop", repair: "repair", redistribute: "redistribute", revise_standard: "revise_standard",
};
export { RESOURCE_RIGHTS };

export function lineActionProblems(a: { action: LineAction; survivingRoute?: string | null; justification?: string | null }): string[] {
  const p: string[] = [];
  if (!a.justification?.trim()) p.push("justification_missing");
  // §12: a stop never withdraws an essential service to prove a dependence.
  if (a.action === "stop" && !a.survivingRoute?.trim()) p.push("surviving_route_missing");
  return p;
}

// ---------------------------------------------------------------------------
// Time saved by automation is not free time returned to workers (§9.2, §10; Book VII §7)
// ---------------------------------------------------------------------------

export type TimeAccount = {
  savedHours: number;
  returnedHours: number;
  reassignedHours: number;
  unpaidShiftHours: number;
  recapturedHours: number;
  incomeMaintained: boolean | null;
};

export function timeReturn(t: TimeAccount) {
  const notes: string[] = [];
  // Released hours without maintained income are a lost relation, not free time.
  const returnedFree = t.incomeMaintained === true ? t.returnedHours : 0;
  const releasedUnsupported = t.incomeMaintained === true ? 0 : t.returnedHours;
  const unaccounted = Math.max(0, t.savedHours - t.returnedHours - t.reassignedHours);
  if (releasedUnsupported > 0) notes.push("released_unsupported");
  if (t.unpaidShiftHours > 0) notes.push("shifted_unpaid");
  if (t.recapturedHours > 0) notes.push("recaptured");
  if (unaccounted > 0) notes.push("unaccounted");
  if (t.incomeMaintained === null) notes.push("income_unknown");
  return {
    saved: t.savedHours,
    returnedFree,
    releasedUnsupported,
    reassigned: t.reassignedHours,
    shiftedUnpaid: t.unpaidShiftHours,
    recaptured: t.recapturedHours,
    unaccounted,
    /** Share of saved hours that became protected, supported free time. Null when nothing was saved. */
    returnShare: t.savedHours > 0 ? Math.max(0, returnedFree - t.recapturedHours) / t.savedHours : null,
    notes,
  };
}

// ---------------------------------------------------------------------------
// §7 Twelve conditional industrial futures (constructed fixtures, A–L)
// ---------------------------------------------------------------------------

export const SCENARIOS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"] as const;
export type Scenario = (typeof SCENARIOS)[number];

type FixtureText = { name: string; assets: string; labour: string; capital: string; automation: string; maintenance: string; energy: string; resources: string; critical: string; intervention: string; defeat: string };
export type IndustryFixture = { scenario: Scenario; profile: 0 | 1 | 2 | 3; energyLimit: number; resourceLimit: number; en: FixtureText; ja: FixtureText };

/** Every fixture is constructed. The profile index chooses one Study I substitutability vector for the default WDT run. */
export const INDUSTRY_FIXTURES: IndustryFixture[] = [
  { scenario: "A", profile: 1, energyLimit: 40, resourceLimit: 600,
    en: { name: "Demonstration economy (recorded skill)", assets: "Teleoperation rigs, demonstration logs, trained control policies", labour: "Operators whose demonstrations train the policy", capital: "Owner of training and deployment authority", automation: "Policies replay recorded skills in execution; verification partly human", maintenance: "Vendor maintains rigs and models", energy: "Moderate, grid-supplied", resources: "Logs and compute; storage held by vendor", critical: "Training and deployment authority", intervention: "Negotiable capture, use and return conditions", defeat: "Contributors cannot stop a use or obtain return after capture" },
    ja: { name: "実演経済（記録された技能）", assets: "遠隔操作装置、実演記録、学習済み制御方策", labour: "実演が方策の学習に使われる作業者", capital: "学習と配備の権限の保有者", automation: "記録した技能を実行で再生。検証は一部人が担う", maintenance: "装置とモデルは販売元が保守", energy: "中程度。系統電力", resources: "記録と計算資源。保存は販売元", critical: "学習と配備の権限", intervention: "記録・利用・還元の条件を交渉可能にする", defeat: "記録後に貢献者が利用を止められず、還元も得られない" } },
  { scenario: "B", profile: 2, energyLimit: 60, resourceLimit: 900,
    en: { name: "Privately autonomous factory", assets: "Autonomous line, warehouse, supply contracts", labour: "Few remaining technicians; former operators outside", capital: "Private owner; access by income and screening", automation: "Execution and verification largely automated", maintenance: "Contracted supplier", energy: "High, contracted", resources: "Purchased inputs", critical: "Income, screening, supplier control", intervention: "Direct access, bounded guarantees, alternative provision", defeat: "Physical sufficiency coexists with unmet need among those without income" },
    ja: { name: "私的な自律工場", assets: "自律生産ライン、倉庫、供給契約", labour: "残る少数の技術者。元の作業者は外部", capital: "私的所有者。所得と審査で利用が決まる", automation: "実行と検証の大半が自動化", maintenance: "契約した供給者", energy: "大。契約による", resources: "購入した投入物", critical: "所得、審査、供給者の支配", intervention: "直接の利用、上限つき保証、代替供給", defeat: "物理的には足りているのに、所得のない人の必要が満たされない" } },
  { scenario: "C", profile: 2, energyLimit: 50, resourceLimit: 700,
    en: { name: "Successor workshop (recursive design)", assets: "Design systems that design the next tools", labour: "Designers whose criteria the successor inherits", capital: "Holder of the inherited evaluator", automation: "Design and execution recursive; refusal path unclear", maintenance: "Successor maintains predecessor", energy: "Moderate", resources: "Shared fabrication inputs", critical: "Inherited evaluator and ability to interrupt", intervention: "Independent refusal and successor acceptance tests", defeat: "No body outside the loop can interrupt or reject a successor" },
    ja: { name: "後継者の工房（再帰的設計）", assets: "次の道具を設計する設計システム", labour: "評価基準が後継に受け継がれる設計者", capital: "受け継がれた評価器の保有者", automation: "設計と実行が再帰的。拒否の経路は不明確", maintenance: "後継が先行機を保守", energy: "中程度", resources: "共有の製作投入物", critical: "受け継がれた評価器と中断の能力", intervention: "独立した拒否と後継の受入試験", defeat: "ループの外の誰も中断や後継の拒否をできない" } },
  { scenario: "D", profile: 1, energyLimit: 30, resourceLimit: 400,
    en: { name: "Augmented and heterogeneous labour", assets: "Augmentation devices, assistive systems", labour: "Augmented workers and assistive machines", capital: "Device owner", automation: "Shared execution between bodies and devices", maintenance: "Bodily maintenance and device repair", energy: "Low to moderate", resources: "Spares for devices", critical: "Device ownership, bodily maintenance and repair", intervention: "Interoperability, non-coercion and support", defeat: "A body loses function when a device's support ends" },
    ja: { name: "拡張された異質な労働", assets: "拡張装置、支援システム", labour: "拡張された作業者と支援機械", capital: "装置の所有者", automation: "身体と装置が実行を分担", maintenance: "身体の維持と装置の修理", energy: "小〜中程度", resources: "装置の予備部品", critical: "装置の所有、身体の維持と修理", intervention: "相互運用性、非強制、支援", defeat: "装置の支援が終わると身体が機能を失う" } },
  { scenario: "E", profile: 2, energyLimit: 70, resourceLimit: 1000,
    en: { name: "Reduced wage dependence", assets: "Network producing and renewing essentials", labour: "No current wage labour in the named tasks", capital: "Productive property and allocation authority", automation: "Production and renewal within the declared boundary", maintenance: "Inside the network", energy: "Declared within boundary", resources: "Declared within boundary", critical: "Productive property and resource allocation", intervention: "Employment-independent entitlements and joint control", defeat: "Access remains tied to assets and credentials" },
    ja: { name: "賃労働への依存の縮小", assets: "必需品を生産・更新するネットワーク", labour: "指定した作業に現在の賃労働はない", capital: "生産的財産と配分の権限", automation: "宣言した境界内で生産と更新", maintenance: "ネットワーク内", energy: "境界内で宣言", resources: "境界内で宣言", critical: "生産的財産と資源配分", intervention: "雇用に依存しない受給権と共同管理", defeat: "利用が資産と資格に結びついたまま" } },
  { scenario: "F", profile: 3, energyLimit: 45, resourceLimit: 600,
    en: { name: "Maintenance oligopoly", assets: "Robotic lines; calibration, firmware and spares held by few", labour: "Line operators displaced; repair specialists gain leverage", capital: "Suppliers controlling service credentials", automation: "Execution automated; maintenance not reproducible locally", maintenance: "Handful of credentialed specialists", energy: "Moderate", resources: "Proprietary spares", critical: "Service credentials, calibration and spare parts", intervention: "Public repair facility, interoperable credentials", defeat: "A cooperative owns machines it cannot lawfully service" },
    ja: { name: "保守の寡占", assets: "ロボットライン。校正・ファームウェア・予備部品は少数が保有", labour: "ライン作業者は職を失い、修理専門家の交渉力が増す", capital: "サービス資格を握る供給者", automation: "実行は自動化。保守は現地で再現できない", maintenance: "資格を持つ少数の専門家", energy: "中程度", resources: "独占的な予備部品", critical: "サービス資格、校正、予備部品", intervention: "公的修理施設、相互運用できる資格", defeat: "協同組合が合法に保守できない機械を所有している" } },
  { scenario: "G", profile: 2, energyLimit: 20, resourceLimit: 700,
    en: { name: "Energy creditor", assets: "Machine factory whose output the town may allocate", labour: "Not the binding constraint", capital: "Energy supplier's contractual priority", automation: "High", maintenance: "Contracted", energy: "Allocated to higher-paying customers in disruption", resources: "Adequate", critical: "Energy priority during disruption", intervention: "Public entitlement, contractual priority, distributed generation", defeat: "An unspent balance and no delivered production" },
    ja: { name: "エネルギーの債権者", assets: "町が産出を配分できる機械工場", labour: "制約ではない", capital: "エネルギー供給者の契約上の優先順位", automation: "高い", maintenance: "契約", energy: "途絶時は高く払う顧客に配分", resources: "十分", critical: "途絶時のエネルギーの優先順位", intervention: "公的受給権、契約上の優先、分散型発電", defeat: "使われない残高があり、生産物は届かない" } },
  { scenario: "H", profile: 1, energyLimit: 50, resourceLimit: 700,
    en: { name: "Unemployed creditor", assets: "Robotic system the workers helped develop", labour: "Former developers holding revenue claims", capital: "Successor system's owner", automation: "Successor replaces the old system", maintenance: "Owner", energy: "Adequate", resources: "Adequate", critical: "Market value of a past contribution", intervention: "Contribution-independent entitlement, collective asset, decision share", defeat: "The claim becomes worthless while production continues" },
    ja: { name: "失業した債権者", assets: "作業者が開発に関わったロボットシステム", labour: "収益請求権を持つ元の開発者", capital: "後継システムの所有者", automation: "後継が旧システムを置き換える", maintenance: "所有者", energy: "十分", resources: "十分", critical: "過去の貢献の市場価値", intervention: "貢献に依存しない受給権、共同資産、決定への参加", defeat: "生産が続くのに請求権が無価値になる" } },
  { scenario: "I", profile: 2, energyLimit: 55, resourceLimit: 800,
    en: { name: "Autonomous trust", assets: "Two autonomous enterprises sharing one energy and mineral supplier", labour: "No purchased human labour inside the network", capital: "Trust owners receiving sales revenue", automation: "Full within the network", maintenance: "Inside the trust", energy: "Shared supplier", resources: "Shared supplier", critical: "Amendment power that survives the trustee's disagreement", intervention: "Binding rule held constant while authority varies", defeat: "The trustee rescinds a voluntarily accepted rule" },
    ja: { name: "自律的なトラスト", assets: "一つのエネルギー・鉱物供給者を共有する二つの自律企業", labour: "ネットワーク内で人の労働を購入しない", capital: "売上を受け取るトラストの所有者", automation: "ネットワーク内で完全", maintenance: "トラスト内", energy: "共有の供給者", resources: "共有の供給者", critical: "受託者が反対しても残る改定権", intervention: "規則を固定したまま権限を変えて比較", defeat: "受託者が任意に受け入れた規則を撤回する" } },
  { scenario: "J", profile: 2, energyLimit: 30, resourceLimit: 300,
    en: { name: "Nonmonetary gate", assets: "Dispenser supplying 8 units to 12 bodies each period", labour: "No wage, no money", capital: "Small group controlling who may approach", automation: "Production adequate for 8 units", maintenance: "Not binding", energy: "Not binding", resources: "8 units per period", critical: "Admission rule", intervention: "Rotating access rule", defeat: "Unequal access persists without wages or money (6/3 vs 4)" },
    ja: { name: "非貨幣的な関門", assets: "毎期12の身体に8単位を供給する配給機", labour: "賃金も貨幣もない", capital: "誰が近づけるかを決める少数の集団", automation: "8単位分の生産は十分", maintenance: "制約ではない", energy: "制約ではない", resources: "毎期8単位", critical: "利用許可の規則", intervention: "順番に回る利用規則", defeat: "賃金も貨幣もないのに不平等な利用が続く（6/3 対 4）" } },
  { scenario: "K", profile: 3, energyLimit: 25, resourceLimit: 350,
    en: { name: "Repair assembly", assets: "Proprietary augmentations, assistive systems, repair devices", labour: "An assembly of people, assistive systems and repair devices", capital: "Supplier ending support", automation: "Productivity index keeps scoring survivors", maintenance: "Supplier support ended", energy: "Low", resources: "Independent spares needed", critical: "Compatibility protocol and spares", intervention: "Change the protocol; obtain independent spares", defeat: "Temporary repair subsidy in exchange for permanent vendor dependence" },
    ja: { name: "修理の集会", assets: "独占的な拡張装置、支援システム、修理装置", labour: "人、支援システム、修理装置からなる集会", capital: "サポートを終了する供給者", automation: "生産性指数は生き残った身体を高く評価し続ける", maintenance: "供給者のサポートは終了", energy: "小", resources: "独立した予備部品が必要", critical: "互換性の規約と予備部品", intervention: "規約を変え、独立した予備部品を得る", defeat: "一時的な修理補助と引き換えに恒久的な販売元依存を受け入れる" } },
  { scenario: "L", profile: 3, energyLimit: 38, resourceLimit: 520,
    en: { name: "Planetary supplier", assets: "Off-world factory; components made elsewhere", labour: "No local human workers", capital: "Distant owner holding a contract", automation: "Local production automated; validation remote", maintenance: "Remote validation and delayed spares", energy: "Plentiful incident energy, storage limited", resources: "Delayed consignments", critical: "Supply schedule, transport delay and remote validation", intervention: "Independently qualified local validation and reserve spares", defeat: "A spare that arrives after the life-support deadline" },
    ja: { name: "惑星間の供給者", assets: "地球外の工場。部品は別の場所で製造", labour: "現地に人の作業者はいない", capital: "契約を持つ遠方の所有者", automation: "現地生産は自動化。検証は遠隔", maintenance: "遠隔検証と遅れて届く予備部品", energy: "入射エネルギーは豊富、貯蔵は限られる", resources: "遅れて届く荷", critical: "供給日程、輸送遅延、遠隔検証", intervention: "独立に資格を得た現地検証と予備部品の備蓄", defeat: "生命維持の期限を過ぎて届く予備部品" } },
];

export function fixtureFor(scenario: string | null | undefined): IndustryFixture | undefined {
  return INDUSTRY_FIXTURES.find((f) => f.scenario === scenario);
}

/** The default WDT run for a fixture uses a Study I profile and middle parameters. Constructed, not measured. */
export function defaultWdtParams(f: IndustryFixture): WdtParams {
  return { a: STUDY_I_PROFILES[f.profile], wage: 18, decay: 0.01, renewal: 0.12, transition: 2 };
}

// ---------------------------------------------------------------------------
// §2.4 / §6.1 Two departments, resource limits and the reproduction-closure test
// ---------------------------------------------------------------------------

/** K_j(t+1) = K_j − d_j + r_j + x_j, with e_X X + e_Y Y ≤ E and m_X X + m_Y Y ≤ M. */
export function departmentStep(s: { K: [number, number]; d: [number, number]; r: [number, number]; x: [number, number]; Y: number; eX: number; eY: number; mX: number; mY: number; E: number; M: number }) {
  const X = s.r[0] + s.r[1] + s.x[0] + s.x[1];
  const energy = s.eX * X + s.eY * s.Y, material = s.mX * X + s.mY * s.Y;
  const problems: string[] = [];
  if (energy > s.E + 1e-9) problems.push("energy_exceeded");
  if (material > s.M + 1e-9) problems.push("material_exceeded");
  return { X, energy, material, feasible: problems.length === 0, problems, K: [0, 1].map((j) => s.K[j] - s.d[j] + s.r[j] + s.x[j]) as [number, number] };
}

/** §6.1: closure holds only for declared functions independently renewed inside the boundary; an empty panel is not independence. */
export function closureTest(fns: { name: string; renewed: boolean | null }[]): "not_tested" | "failed" | "unresolved" | "passed_within_boundary" {
  if (!fns.length) return "not_tested";
  if (fns.some((f) => f.renewed === false)) return "failed";
  if (fns.some((f) => f.renewed === null)) return "unresolved";
  return "passed_within_boundary";
}

// ---------------------------------------------------------------------------
// §2.6 / §11.11 Exact boundary countermodels
// ---------------------------------------------------------------------------

const B0 = BigInt(0), B1 = BigInt(1);

export class Frac {
  readonly n: bigint; readonly d: bigint;
  constructor(n: bigint | number, d: bigint | number = B1) {
    let N = BigInt(n), D = BigInt(d);
    if (D === B0) throw new Error("division by zero");
    if (D < B0) { N = -N; D = -D; }
    const g = Frac.gcd(N < B0 ? -N : N, D);
    this.n = g ? N / g : N; this.d = g ? D / g : D;
  }
  static gcd(a: bigint, b: bigint): bigint { while (b) [a, b] = [b, a % b]; return a || B1; }
  add(o: Frac) { return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Frac) { return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Frac) { return new Frac(this.n * o.n, this.d * o.d); }
  div(o: Frac) { return new Frac(this.n * o.d, this.d * o.n); }
  isZero() { return this.n === B0; }
  toString() { return this.d === B1 ? `${this.n}` : `${this.n}/${this.d}`; }
}

/** v = l(I − A)^(-1), exact. A is given by columns (inputs per unit of each output). */
export function labourContent(Acols: Frac[][], l: Frac[]): Frac[] {
  const n = l.length;
  // M = I − A, as rows: M[i][j] = δij − A[i][j], A[i][j] = Acols[j][i].
  const M = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => new Frac(i === j ? 1 : 0).sub(Acols[j][i])));
  // Solve v M = l  ⇔  Mᵀ vᵀ = lᵀ by Gauss–Jordan.
  const aug = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => M[j][i]), l[i]]);
  for (let c = 0; c < n; c++) {
    const p = aug.findIndex((row, r) => r >= c && !row[c].isZero());
    if (p < 0) throw new Error("singular");
    [aug[c], aug[p]] = [aug[p], aug[c]];
    const piv = aug[c][c];
    aug[c] = aug[c].map((x) => x.div(piv));
    for (let r = 0; r < n; r++) if (r !== c && !aug[r][c].isZero()) {
      const k = aug[r][c];
      aug[r] = aug[r].map((x, j) => x.sub(k.mul(aug[c][j])));
    }
  }
  return aug.map((row) => row[n]);
}

/** §11.11: A columns (1/4, 1/4) and (1/5, 1/5); l = (1, 2) → (26/11, 34/11); l = (0, 0) → (0, 0). */
export function labourCountermodel() {
  const A = [[new Frac(1, 4), new Frac(1, 4)], [new Frac(1, 5), new Frac(1, 5)]];
  return {
    withLabour: labourContent(A, [new Frac(1), new Frac(2)]).map(String),
    withoutLabour: labourContent(A, [new Frac(0), new Frac(0)]).map(String),
  };
}

/** §11.11: eight buyers with 10 tokens each, plant with none; eight goods sold at one token. Total money unchanged. */
export function cashTransferCountermodel(buyers = 8, holding = 10, price = 1) {
  const before = { plant: 0, buyers: Array(buyers).fill(holding) as number[] };
  const after = { plant: buyers * price, buyers: before.buyers.map((b) => b - price) };
  const total = (s: { plant: number; buyers: number[] }) => s.plant + s.buyers.reduce((a, b) => a + b, 0);
  return { before, after, totalBefore: total(before), totalAfter: total(after), currentWages: 0 };
}

/** §11.11 / Scenario J: 12 bodies, 8 units per period, 6 periods. Exclusive gate vs full rotation. */
export function nonmonetaryGate(bodies = 12, units = 8, periods = 6, privileged = 4) {
  const gate = Array(bodies).fill(0) as number[];
  const rotate = Array(bodies).fill(0) as number[];
  const others = bodies - privileged, slots = units - privileged;
  for (let t = 0; t < periods; t++) {
    for (let i = 0; i < privileged; i++) gate[i]++;
    for (let k = 0; k < slots; k++) gate[privileged + ((t * slots + k) % others)]++;
    for (let k = 0; k < units; k++) rotate[(t * units + k) % bodies]++;
  }
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  return { gate, rotate, totalGate: sum(gate), totalRotate: sum(rotate) };
}

/** §7.1: 100 persons, 20 with cash, stock 100; a disruption limits supply to `shock`. */
export function allocationCountermodel(persons = 100, cashHolders = 20, stock = 100, shock = 60) {
  return {
    market: Math.min(cashHolders, stock), entitlement: Math.min(persons, stock),
    unsold: stock - Math.min(cashHolders, stock),
    shockEntitlement: Math.min(persons, shock), shockUnmet: persons - Math.min(persons, shock),
  };
}

/** §11.13: inclusive ballot 7/12 passes; excluding three yes-voting claimants leaves 4/9, which fails. */
export function franchiseWitness(voters = 12, yes = 7, excludedYes = 3, excluded = 3) {
  const passes = (y: number, n: number) => y * 2 > n;
  return { inclusive: { yes, of: voters, passes: passes(yes, voters) }, restricted: { yes: yes - excludedYes, of: voters - excluded, passes: passes(yes - excludedYes, voters - excluded) } };
}
