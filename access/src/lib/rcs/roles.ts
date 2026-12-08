import type { Lang } from "@/lib/i18n";

/**
 * Spec §11: screens separated by who uses them. These are views, not permissions — every RCS member can
 * open every view, and no view grants authority over another member. Housing-support users never need
 * these screens: their pages (/housing, /cases, /appeal) carry no theory.
 */
export const AUDIENCES = ["researcher", "technician", "operator", "research"] as const;
export type Audience = (typeof AUDIENCES)[number];

/** Which RCS section belongs to which audience. The first key of each list is its home. */
export const AUDIENCE_ITEMS: Record<Audience, string[]> = {
  researcher: ["dashboard", "registry", "evidence", "graph", "verification", "audit", "opportunities", "profile", "account", "privacy"],
  technician: ["technician", "rsrs", "production"],
  operator: ["operator", "guarantees", "governance", "constitution", "protection", "schedules", "transparency"],
  research: ["research-mode", "rdt", "atlas", "iros", "reproduction", "simulator", "integration", "ai-assist"],
};

export function audienceOf(path: string, lang: Lang): Audience {
  const rest = path.replace(`/${lang}/rcs`, "").split("/")[1] ?? "";
  for (const a of AUDIENCES) if (AUDIENCE_ITEMS[a].includes(rest || "dashboard")) return a;
  return "researcher";
}

const en = {
  aud_: { researcher: "Researcher", technician: "Technician", operator: "Institution operation", research: "Research mode" } as Record<Audience, string>,
  audNote: "Views for different work. Any member can open any view; none gives authority over another member.",
  technicianHome: "Technician home", operatorHome: "Operation home", researchHome: "Research mode home", integration: "Integrated comparison", account: "Account and beta access",
  tech: {
    title: "Technician home",
    intro: "For people who build, maintain, calibrate or repair the apparatus, lines and computing that research and production run on. Your work is recorded as capability and as operations — never as a score of you.",
    items: [
      ["rsrs/bearers", "Bearers and capabilities (Book V)", "Register a bearer (a person, an instrument, a computing system, an AI) and its capabilities. A proposed capability stays proposed until an independent test verifies it."],
      ["rsrs", "Research operations (Book V)", "See which operations need which capability, reserve, consent and verify. Refusing or leaving leaves no adverse mark."],
      ["production", "Production lines (Book III)", "The rights over a line are separate: own, manage, use, stop, repair, redistribute, revise the standard. A stop names a surviving route."],
      ["rsrs/standards", "Standards (Book V)", "Versioned research standards with successor probes; a revision does not silently change what was verified before."],
    ] as [string, string, string][],
    safety: "This build controls no external scientific device and runs no intervention on a human body. Anything that would needs explicit approval outside the software.",
  },
  op: {
    title: "Institution operation home",
    intro: "For members who run the shared institutions — collectively, through recorded rules. There is no operator who can act alone: every rule change, guarantee and restriction is a record that others can contest.",
    items: [
      ["governance", "Rule governance", "Proposals, votes and rule versions whose parameters take effect."],
      ["constitution", "Constitution (Book VII)", "Non-conversion registers, mandates, thresholds, the time dividend, falsification gates, institutional expiry and replacement with run-off."],
      ["guarantees", "Collective guarantees", "Pledges with caps; no money changes hands in this build."],
      ["protection", "Protective operations (Book IV)", "Scoped, reviewable restrictions with separate clocks. No person score, no prediction, no permanent list."],
      ["transparency", "Security and transparency", "Ledger verification, checkpoints, rate limits, privilege log."],
    ] as [string, string, string][],
    org: "Staff of a housing-support organisation use the institutional demo instead:",
    orgLink: "Organisation workspace",
  },
  rm: {
    title: "Research mode",
    intro: "The full apparatus of the monograph for those who study it: MSOI addresses, thresholds, mathematical models, institutional comparisons and evidence states. Nothing here is needed to use the housing or research services.",
    groups: [
      ["Thresholds", [["constitution/thresholds", "RDT / WDT / CDT studies (Book VII)"], ["rdt", "Researcher discard threshold (Book II)"], ["constitution/dynamics", "RDT · CDT · RSRS rounds as state transitions"]]],
      ["Succession", [["iros", "IROS, responsibility and succession (Book VII §5)"]]],
      ["MSOI and operational shapes", [["protection", "MSOI evidence and the nine candidates (Book IV)"], ["atlas", "MS0–MS10 relations, Five-S, substrates and the twenty-feature register (Book VI)"]]],
      ["Models and labs", [["production/lab", "Book III §11 lab"], ["rsrs/lab", "Book V §12 lab"], ["protection/lab", "Book IV Studies A and B"], ["atlas/lab", "Book VI Experiments Q–T, E, B, S"], ["reproduction", "Numerical reproduction of every experiment"]]],
      ["Institutional comparison", [["simulator", "RCS institution simulator (Book II mechanisms)"], ["integration", "Integrated comparison (Books I–VII)"]]],
    ] as [string, [string, string][]][],
    evidence: "Evidence states used throughout: supported, contradicted, unresolved. Unknown is never entered as a negative finding.",
  },
};
export type RolesDict = typeof en;
const ja: RolesDict = {
  aud_: { researcher: "研究者", technician: "技術者", operator: "制度運営", research: "研究モード" },
  audNote: "仕事の種類ごとの画面です。どのメンバーもすべての画面を開けます。どの画面も他のメンバーに対する権限を与えません。",
  technicianHome: "技術者のホーム", operatorHome: "運営のホーム", researchHome: "研究モードのホーム", integration: "統合制度比較", account: "アカウントとベータ",
  tech: {
    title: "技術者のホーム",
    intro: "研究と生産が依拠する装置・ライン・計算機を作り、保守し、較正し、修理する人のための画面です。あなたの仕事は能力と作動として記録され、あなた自身の点数にはなりません。",
    items: [
      ["rsrs/bearers", "担い手と能力（第V巻）", "担い手（人、装置、計算システム、AI）とその能力を登録します。提案された能力は、独立した試験で検証されるまで提案のままです。"],
      ["rsrs", "研究作動（第V巻）", "どの作動にどの能力が要るかを見て、予約・同意・検証を行います。拒否や離脱は不利な記録を残しません。"],
      ["production", "生産ライン（第III巻）", "ラインに対する権利は分かれています：所有、管理、使用、停止、修理、再配分、基準の改訂。停止には存続する経路を示します。"],
      ["rsrs/standards", "基準（第V巻）", "版のある研究基準と後継の試験。改訂は以前に検証されたものを黙って変えません。"],
    ],
    safety: "このビルドは外部の科学装置を制御せず、人体への介入も行いません。それに当たることには、ソフトウェアの外での明示的な承認が必要です。",
  },
  op: {
    title: "制度運営のホーム",
    intro: "共有された制度を、記録された規則を通じて共同で運営するメンバーのための画面です。単独で行動できる運営者はいません。規則の変更、保証、制限はすべて他の人が異議を申し立てられる記録です。",
    items: [
      ["governance", "規則ガバナンス", "提案、投票、パラメータが実際に効く規則の版。"],
      ["constitution", "制度基盤（第VII巻）", "非転換の登録簿、委任、閾値、時間配当、反証ゲート、run-offを伴う制度の失効と置き換え。"],
      ["guarantees", "共同保証", "上限つきの保証引受け。このビルドでは金銭は動きません。"],
      ["protection", "保護的作動（第IV巻）", "範囲を限り見直せる制限と、分かれた時計。人物の点数・予測・恒久的な名簿はありません。"],
      ["transparency", "セキュリティと透明性", "台帳の検証、チェックポイント、利用制限、権限の記録。"],
    ],
    org: "住まい支援団体のスタッフは、こちらの法人向けデモを使います：",
    orgLink: "団体のワークスペース",
  },
  rm: {
    title: "研究モード",
    intro: "原本の装置一式を、それを研究する人のために示します：MSOIの番地、臨界点、数理モデル、制度比較、証拠の状態。住まいや研究のサービスを使うためにここを理解する必要はありません。",
    groups: [
      ["臨界点", [["constitution/thresholds", "RDT・WDT・CDTの調査（第VII巻）"], ["rdt", "研究者廃棄閾値（第II巻）"], ["constitution/dynamics", "RDT・CDT・RSRSラウンドの状態遷移"]]],
      ["継承", [["iros", "IROS・責任・継承（第VII巻§5）"]]],
      ["MSOIと作動形状", [["protection", "MSOIの証拠と9つの候補（第IV巻）"], ["atlas", "MS0〜MS10の関係・Five-S・基盤比較・20特徴の登録簿（第VI巻）"]]],
      ["モデルと実験", [["production/lab", "第III巻§11の実験"], ["rsrs/lab", "第V巻§12の実験"], ["protection/lab", "第IV巻の研究AとB"], ["atlas/lab", "第VI巻の実験Q〜T、E、B、S"], ["reproduction", "全実験の数値再現"]]],
      ["制度比較", [["simulator", "RCS制度比較シミュレーター（第II巻の機構）"], ["integration", "統合制度比較（第I〜VII巻）"]]],
    ],
    evidence: "全体で使う証拠の状態：裏づけあり、反証あり、未決。不明を否定的な所見として記録することはありません。",
  },
};
export function rolesDict(lang: Lang): RolesDict { return lang === "ja" ? ja : en; }
