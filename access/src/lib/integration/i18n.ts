import type { Lang } from "@/lib/i18n";
import type { FormLabels } from "@/components/rcs/action-form";

const en = {
  title: "Integrated institution comparison (Books I–VII)",
  intro: "One synthetic environment in which the mechanisms of all seven books and the Recourse supplement act on the same population, with the same random events. It asks under which conditions CSCS improves access — and under which it produces the very things it opposes: new credit capital, a classed guarantee, re-monopolised assets, fixed opportunities, recaptured free time, concentrated rule-making, new dependence on non-human capability, or its own expiry.",
  limits: "How to read this",
  limit_: [
    "Synthetic. The model was designed for this build; the monograph does not specify a combined model. Results describe the model under its assumptions, not any real institution, and are not evidence of social effect.",
    "No composite score. Every outcome and every failure detector stands on its own, with a 95% interval across seeds and the paired difference from the control.",
    "Seven state variables are kept apart: credit state, research resources, productive assets, labour time, guarantee burden, research opportunities, rule-revision authority.",
    "Common random numbers: every random event is a pure function of (seed, stream, person, period), so switching a mechanism never reshuffles what everything else sees.",
    "Failure thresholds are stipulated, not fitted. A raised detector is a reason to look, not a verdict.",
    "Book IV enters only as scoped vs broad restriction after a constructed incident. Nothing predicts offending or scores a person.",
  ],
  mechanisms: "Mechanisms and their sources", mech_: {
    nonConversion: "Non-conversion: financial marks do not block research; research credit buys neither assets nor votes; guarantees earn no credit",
    markExpiry: "Credit marks expire after a set life", collectiveGuarantee: "Collective guarantee for marked applicants, capped per guarantor",
    recourse: "Recourse after approval: property held and the window extended across approval → property → contract → move-in",
    scopedProtection: "Scoped, reviewed restriction instead of a broad permanent freeze", rsrs: "RSRS allocation: lottery among the qualified with a newcomer reserve, instead of rank by accumulated credit",
    collectiveAssets: "Collective control of productive assets: no share market; half of revenue shared", timeReturn: "Automation-saved hours returned as free time; no worker discard (WDT)",
    ruleRevision: "Rule revision with authority capped and affected consent; exclusionary rules sunset", dependencyDiversification: "Authorised alternate providers for non-human research capability",
    institutionalExpiry: "Periodic review: CSCS expires (with run-off) when it shows two failure signs at two consecutive reviews",
  } as Record<string, string>,
  source: "Source", seeds: "Seeds",
  cond_: { control: "Control (no CSCS)", staffOnly: "Staff only (same housing help, no CSCS mechanism)", schedulerOnly: "Scheduler only (RSRS, nothing else)", resourceOnly: "Resource base only (collective assets, nothing else)", cscs: "Full CSCS (coupled)", cscsDegraded: "CSCS without non-conversion, RSRS and diversification (stress)" } as Record<string, string>,
  outcomesTitle: "Outcomes", outcomesNote: "Mean [95% interval] across seeds; Δ is the paired difference from the control.",
  out_: {
    moveIn: "Housing seekers actually moved in", approvalWithoutMoveIn: "Approvals that lapsed before move-in", tenancyLoss: "Tenancies lost after a shock",
    researchAccess: "Share with any research slot", newcomerAccess: "Newcomers with any research slot", falseExclusion: "Capable people with no slot",
    researchOutput: "Research output per period", collateralExclusion: "Person-periods excluded after an incident", freeTimeReturned: "Free hours returned per worker-period",
    workerDiscards: "Workers discarded", opsLostOutage: "Research operations lost in a provider outage", staffHours: "Staff assistance (person-periods)", exclusionaryRules: "Exclusionary rules passed",
  } as Record<string, string>,
  failuresTitle: "Can CSCS fail? Eight detectors (spec §10)", failuresNote: "Metric mean, and in brackets the share of seeds in which it reaches the threshold. — means not applicable (for example, no guarantee exists in the control).",
  fail_: {
    creditCapital: "New credit capital: inequality (Gini) of accumulated research credit", guaranteeClassing: "Classed guarantee: share of burden on lower-wealth guarantors",
    assetRemonopolisation: "Asset re-monopolisation: rise in the top decile's share of private asset units", opportunityFixation: "Fixed opportunity: chance a slot holder holds again next period",
    freeTimeRecapture: "Free-time recapture: share of saved hours not returned", authorityConcentration: "Concentrated rule-making: top decile's share of authority",
    nonHumanDependency: "Non-human dependency: largest provider's share of research operations", cscsExpiry: "CSCS itself expires",
  } as Record<string, string>,
  threshold: "Threshold",
  ablationTitle: "Ablation: full CSCS minus one mechanism", ablationNote: "Which detectors rise, and which outcomes fall, when one mechanism is removed. A mechanism whose removal changes nothing is redundant under these assumptions — that is a finding, not an error.",
  without: "Without", changed: "Changes from full CSCS", none: "No change",
  sensTitle: "Sensitivity (one parameter at a time)", sensNote: "Share of seeds in which each detector is raised, control vs full CSCS, at three levels of one parameter.",
  param_: { automationMax: "Automation reached", resourcesPerCapita: "Research slots per person", guarantorCap: "Guarantees per guarantor (cap)", vendorPull: "Pull toward the largest provider", shockRate: "Credit shock rate" } as Record<string, string>,
  raised: "raised", control: "Control", cscs: "CSCS",
  runsTitle: "Stored runs (replayable)", runsNote: "A stored run keeps its parameters, seeds and result hash on the ledger. Replaying it recomputes the result with the current code and compares hashes.",
  label: "Label", store: "Store a run with default parameters", replay: "Replay", identical: "Identical on replay", differs: "Differs on replay", otherModel: "Stored with another model version; not replayed",
  hash: "Result hash", created: "Stored", back: "Integrated comparison", noRuns: "No stored runs yet.",
  err_: { run_not_found: "Run not found.", invalid_params: "Parameters out of range.", rate_limited: "Too many simulations this hour; try later." },
};
export type IxDict = typeof en;

const ja: IxDict = {
  title: "統合制度比較（第I〜VII巻）",
  intro: "全7巻と補論の制度機構が、同じ集団と同じ偶然の出来事のもとで作動する一つの合成環境です。CSCSがどの条件でアクセスを改善し、どの条件で自らが批判するものを生み出すのか――新たな信用資本、階級化した共同保証、生産資産の再独占、固定化した研究機会、再回収される自由時間、集中する規則改訂権限、非人間的研究能力への新たな依存、そしてCSCS自身の失効――を問います。",
  limits: "読み方",
  limit_: [
    "合成データです。モデルはこのビルドのために設計したもので、原本は統合モデルを規定していません。結果はその仮定の下でのモデルの振る舞いであり、現実の制度の記述でも社会的効果の証拠でもありません。",
    "総合点はありません。各結果と各失敗検出は独立に、シード間の95%区間と対照との対応差で示します。",
    "7つの状態変数を分けて保持します：信用状態、研究資源、生産資産、労働時間、保証負担、研究機会、規則改訂権限。",
    "共通乱数：偶然の出来事はすべて（シード、系列、人、期）の純粋な関数です。機構を切り替えても他の部分が見る出来事は入れ替わりません。",
    "失敗の閾値は規定値であり、データに当てはめたものではありません。検出は確認のきっかけであって判定ではありません。",
    "第IV巻は、構成された出来事の後の限定的制限と全面凍結の比較としてのみ入ります。犯罪の予測や人物の点数化はしません。",
  ],
  mechanisms: "機構と出典", mech_: {
    nonConversion: "非転換：金融上の記録は研究を妨げず、研究信用で資産も票も買えず、保証で信用は得られない",
    markExpiry: "信用上の記録は定めた期間で失効", collectiveGuarantee: "記録のある申請者への共同保証（保証人ごとの上限あり）",
    recourse: "承認後の救済：承認→物件→契約→入居の間、物件を確保し期間を延長", scopedProtection: "全面的・恒久的な凍結ではなく、範囲を限り見直す制限",
    rsrs: "RSRSによる配分：蓄積信用の順位ではなく、適格者の抽選と新規参加者枠", collectiveAssets: "生産資産の共同管理：持分市場なし、収益の半分を共有",
    timeReturn: "自動化で浮いた時間を自由時間として返還、労働者廃棄なし（WDT）", ruleRevision: "規則改訂：権限の上限と影響を受ける者の同意、排除的規則は期限付き",
    dependencyDiversification: "非人間的研究能力の代替提供者を認可しておく", institutionalExpiry: "定期審査：2回続けて2つの失敗兆候があればCSCSは失効（run-offあり）",
  },
  source: "出典", seeds: "シード数",
  cond_: { control: "対照（CSCSなし）", staffOnly: "スタッフのみ（住まいの支援は同じ、CSCSの機構なし）", schedulerOnly: "スケジューラのみ（RSRSだけ）", resourceOnly: "資源基盤のみ（共同資産だけ）", cscs: "CSCS全体（結合）", cscsDegraded: "非転換・RSRS・分散なしのCSCS（負荷試験）" },
  outcomesTitle: "結果", outcomesNote: "シード間の平均［95%区間］。Δは対照との対応差。",
  out_: {
    moveIn: "住まいを探す人のうち実際に入居した割合", approvalWithoutMoveIn: "入居前に失効した承認の割合", tenancyLoss: "打撃の後に失われた賃貸",
    researchAccess: "研究枠を一度でも得た割合", newcomerAccess: "研究枠を得た新規参加者", falseExclusion: "能力があるのに枠のない人",
    researchOutput: "期あたりの研究産出", collateralExclusion: "出来事の後に排除された人・期", freeTimeReturned: "労働者・期あたり返還された自由時間",
    workerDiscards: "廃棄された労働者", opsLostOutage: "提供者の停止で失われた研究作動", staffHours: "スタッフ支援（人・期）", exclusionaryRules: "可決された排除的規則",
  },
  failuresTitle: "CSCSは失敗しうるか：8つの検出（仕様§10）", failuresNote: "指標の平均と、括弧内は閾値に達したシードの割合。—は該当なし（たとえば対照には共同保証がない）。",
  fail_: {
    creditCapital: "新たな信用資本：蓄積された研究信用の不平等（ジニ係数）", guaranteeClassing: "共同保証の階級化：資産の少ない保証人が負う負担の割合",
    assetRemonopolisation: "生産資産の再独占：上位10%の私的持分比率の上昇", opportunityFixation: "研究機会の固定化：枠の保持者が次期も保持する確率",
    freeTimeRecapture: "自由時間の再回収：浮いた時間のうち返還されなかった割合", authorityConcentration: "規則改訂権限の集中：上位10%の権限比率",
    nonHumanDependency: "非人間的能力への依存：最大の提供者が担う研究作動の割合", cscsExpiry: "CSCS自身の失効",
  },
  threshold: "閾値",
  ablationTitle: "除去実験：CSCS全体から機構を一つ外す", ablationNote: "機構を一つ外したとき、どの検出が上がり、どの結果が下がるか。外しても何も変わらない機構は、この仮定の下では冗長です。それは誤りではなく所見です。",
  without: "外した機構", changed: "CSCS全体からの変化", none: "変化なし",
  sensTitle: "感度分析（一度に一つのパラメータ）", sensNote: "一つのパラメータの3水準で、各検出が上がったシードの割合を対照とCSCS全体で比べます。",
  param_: { automationMax: "到達する自動化率", resourcesPerCapita: "一人あたりの研究枠", guarantorCap: "保証人あたりの保証数（上限）", vendorPull: "最大の提供者への引き寄せ", shockRate: "信用上の打撃の発生率" },
  raised: "検出", control: "対照", cscs: "CSCS",
  runsTitle: "保存した実行（再現可能）", runsNote: "保存した実行は、パラメータ、シード、結果のハッシュを台帳に残します。再現では現在のコードで再計算し、ハッシュを比べます。",
  label: "ラベル", store: "既定のパラメータで実行を保存", replay: "再現", identical: "再現で一致", differs: "再現で不一致", otherModel: "別のモデル版で保存されたため再現しません",
  hash: "結果のハッシュ", created: "保存日時", back: "統合比較", noRuns: "保存した実行はまだありません。",
  err_: { run_not_found: "実行が見つかりません。", invalid_params: "パラメータが範囲外です。", rate_limited: "この1時間のシミュレーションが多すぎます。後で試してください。" },
};

export function ixDict(lang: Lang): IxDict { return lang === "ja" ? ja : en; }
export function ixLabels(base: FormLabels, d: IxDict, submit?: string): FormLabels {
  return { ...base, submit: submit ?? base.submit, errors: { ...base.errors, ...d.err_ } };
}
