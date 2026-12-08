import type { Lang } from "@/lib/i18n";
import type { FormLabels } from "@/components/rcs/action-form";

const en = {
  nav: "Recourse after approval",
  title: "Recourse after approval",
  intro: "A favourable score is neither a lease nor a way to keep one. Approval, a timely decision, an offered unit, a signed contract, moving in and staying are recorded as separate states. None is inferred from another, and a higher approval count is never reported as access.",
  limits: "What this page will not do",
  limit_: [
    "No person score and no ranking. Counts are per stage, never a rate attached to a person.",
    "Possession and continued residence need independent evidence; a status field alone is not a move-in.",
    "Guarantees here are simulation-only. No real guarantee, payment or brokerage is offered before legal review.",
    "A platform is kept only for a demonstrated function: compare it with the staffed route before attributing any outcome to software.",
  ],
  // case section
  access: "Access after approval", stage: "State", occurredOn: "Date", evidence: "Independent evidence", note: "Note", record: "Record state",
  stage_: {
    reached: "Reached for casework", approved_conditional: "Approved, conditional on an unfunded guarantee", approved: "Approved", timely: "Decision before the deadline",
    unit_offered: "Unit offered", contract_signed: "Contract signed", moved_in: "Moved in", retained_30: "Still housed at 30 days", retained_90: "Still housed at 90 days",
    exited_agreed: "Left by agreement", access_lost: "Housing lost", support_lapsed: "Support lapsed", support_restored: "Support restored",
  } as Record<string, string>,
  gap: "Where the chain stops",
  gap_: {
    not_reached: "Not reached", no_approval: "Reached, no approval", conditional_unfunded: "Approval depends on an unfunded guarantee", approved_not_timely: "Approved, decision not yet timely",
    timely_no_unit: "Timely, no unit offered", unit_no_contract: "Unit offered, no contract", contract_no_possession: "Contract signed, not moved in", possessed: "Moved in", retained_90: "Still housed at 90 days",
  } as Record<string, string>,
  routeCont: "Continuity of support", rc_: { uninterrupted: "Uninterrupted", recovered: "Recovered after a lapse (the lapse stays on record)", interrupted: "Interrupted (lapse open)", never_effective: "Never became effective" } as Record<string, string>,
  ended: "Ended", clocks: "Events per clock", clock_: { credit: "Credit clock", system: "System clock", bodily: "Body clock" } as Record<string, string>,
  transaction: "Eight-stage transaction (Book VII §3)", txn_: { approach: "Approach", describe: "Description and decision", offer_reserve: "Offer and reservation", accept: "Acceptance", execute: "Execution", check_delivery: "Delivery checked", dispute_repair: "Dispute and repair", reconcile: "Reconciliation" } as Record<string, string>,
  noEvents: "No access state recorded yet.", by: "by",
  route: "Route", route_: { platform: "Platform", staffed: "Staffed control (no platform)" } as Record<string, string>, setRoute: "Switch to",
  // org page
  funnel: "Access funnel", allCases: "All cases", cases: "Cases", approvedNotMovedIn: "Approved but not moved in", byRoute: "By route",
  funnelNote: "Descriptive counts. Routes can be compared causally only if cases were assigned to them in a matched way.",
  sim: "First-panel mechanism study (synthetic)", simIntro: "The supplement's first panel re-implemented with this project's own seeds: 4 waves × 160 referrals, 32 scenarios (stock 55/125, drift, owner capture, facility 20/60 caps, claim shock), 11 arms. The book's distributions are not fully specified, so numbers differ from its Table 3; the invariants hold exactly.",
  seeds: "Seeds", subset: "Scenarios", subset_: { all: "All 32", scarce: "Scarce stock (55/wave)", ample: "Ample stock (125/wave)", capture: "Owner capture on", drift: "Positive drift", small_facility: "Small facility (20 caps)", shock: "Claim shock" } as Record<string, string>,
  arm: "Arm", arm_: { ordinary: "Ordinary assistance", individual: "Individual recourse (static)", temporal: "Temporal recourse", hold: "Hold", guarantee: "Guarantee", hold_guarantee: "Hold + guarantee", cscs_unprotected: "CSCS, unprotected", cscs_protected: "CSCS, protected", staffed: "Staffed contract", cscs_faster: "CSCS, 2 days faster", cscs_slower: "CSCS, 2 days slower" } as Record<string, string>,
  approvals: "Approvals", moveIns: "Move-ins", gains: "Gains", losses: "Losses", net: "Net", guarantees: "Guarantees", fundDenials: "Fund denials", negative: "Negative conditions", opCost: "Operator ¥", actCost: "Applicant action ¥", ownerFees: "Owner fees ¥",
  perReferrals: "Means per 640 referrals over", conditions: "conditions", invariants: "Invariants (M ≤ T ≤ A, G ≤ M, inventory, reserve, net identity)", violations: "violations",
  staffedSame: "Staffed contract identical to protected CSCS", platformCost: "Platform cost difference per run", yes: "yes", no: "no",
  simNote: "Gains and losses are paired transitions against ordinary assistance, not displacement chains. Negative conditions are kept. Operator cost excludes governance, legal and bridge costs; owner fees are revenue, not profit.",
  sixCase: "Six successes, two readings (Book I ch. 16)", six_: { committed: "Caps committed", reachable: "Of which covering already reachable leases", additional: "Additional leases", residual: "Residual of the ¥4.2m facility" } as Record<string, string>,
  sixNote: "The same six-success headline could also be six additional leases. A success count does not identify which.",
  run: "Run",
  // guarantor ledger
  ledger: "Reserve ledger", ledgerIntro: "A reserve is not a payment. New commitments need liquid funds minus outstanding exposure to cover the new cap. Claims draw down cash and exposure together; release frees exposure. After a sponsor exit, no new commitment is made and existing ones remain funded.",
  notFunded: "No liquidity recorded: only the cap limits apply.", opening: "Opening funds", topUps: "Top-ups", paidClaims: "Paid claims", runOff: "Run-off claims (after exit)", liquid: "Liquid funds", outstanding: "Outstanding exposure", headroom: "Free headroom",
  committedGross: "Gross committed", released: "Released", denials: "Denials", den_: { headroom: "for lack of headroom", sponsor_exit: "after sponsor exit" } as Record<string, string>,
  exited: "Sponsor exited", fund: "Record funding", kind: "Kind", amount: "Amount (¥)", fundKind_: { opening: "Opening funds", top_up: "Top-up" } as Record<string, string>, exit: "Sponsor exit", reason: "Reason",
  err_: {
    case_not_found: "Case not found.", guarantor_not_found: "Guarantor not found.", already_recorded: "This state is already recorded.", evidence_required: "This state needs independent evidence.",
    exit_already_recorded: "An exit is already recorded.", before_prerequisite: "The date is before the state it depends on.", no_open_lapse: "There is no open lapse to restore.",
    requires_approved: "Record a (funded) approval first.", requires_timely: "Record a timely decision first.", requires_unit_offered: "Record an offered unit first.", requires_contract_signed: "Record a signed contract first.",
    requires_moved_in: "Record the move-in first.", requires_retained_30: "Record 30-day residence first.", requires_support_lapsed: "Record a lapse first.",
    sponsor_exited: "The sponsor has exited: no new commitments.", opening_exists: "Opening funds are already recorded.", reserve_headroom: "Not enough free headroom for this cap.",
  } as Record<string, string>,
};

export type RcDict = typeof en;

const ja: RcDict = {
  nav: "承認後の救済",
  title: "承認後の救済",
  intro: "良いスコアは賃貸契約ではなく、住み続ける手段でもありません。承認、期限内の決定、物件の提示、契約、入居、居住の継続を別々の状態として記録します。どれも他から推定せず、承認数を住まいの確保として報告することはしません。",
  limits: "このページがしないこと",
  limit_: [
    "個人のスコアや順位は作りません。数えるのは段階ごとの件数で、人に結びつけた率ではありません。",
    "入居と居住の継続には独立した証拠が必要です。状態欄だけでは入居になりません。",
    "ここでの保証はシミュレーションだけです。法務確認の前に、実際の保証・支払い・仲介は行いません。",
    "プラットフォームは機能が示された場合にだけ残します。成果をソフトウェアに帰する前に、職員だけの経路と比べてください。",
  ],
  access: "承認後の住まいへのアクセス", stage: "状態", occurredOn: "日付", evidence: "独立した証拠", note: "メモ", record: "状態を記録",
  stage_: {
    reached: "支援につながった", approved_conditional: "未拠出の保証を条件とした承認", approved: "承認", timely: "期限内の決定",
    unit_offered: "物件の提示", contract_signed: "契約締結", moved_in: "入居", retained_30: "30日後も居住", retained_90: "90日後も居住",
    exited_agreed: "合意による退去", access_lost: "住まいを失った", support_lapsed: "支援の途切れ", support_restored: "支援の回復",
  },
  gap: "どこで止まっているか",
  gap_: {
    not_reached: "支援につながっていない", no_approval: "つながったが承認なし", conditional_unfunded: "承認が未拠出の保証に依存", approved_not_timely: "承認済み、期限内の決定はまだ",
    timely_no_unit: "期限内だが物件の提示なし", unit_no_contract: "物件の提示はあるが契約なし", contract_no_possession: "契約済みだが入居していない", possessed: "入居済み", retained_90: "90日後も居住",
  },
  routeCont: "支援の連続性", rc_: { uninterrupted: "途切れなし", recovered: "途切れの後に回復（途切れは記録に残る）", interrupted: "途切れたまま", never_effective: "一度も実効的にならなかった" },
  ended: "終了", clocks: "時計ごとの記録数", clock_: { credit: "信用の時計", system: "制度の時計", bodily: "身体の時計" },
  transaction: "8段階の取引（第VII巻 §3）", txn_: { approach: "接近", describe: "記述と決定", offer_reserve: "提示と予約", accept: "受諾", execute: "実行", check_delivery: "提供の確認", dispute_repair: "異議と修復", reconcile: "清算" },
  noEvents: "まだ記録された状態はありません。", by: "記録者",
  route: "経路", route_: { platform: "プラットフォーム", staffed: "職員による対照経路（プラットフォームなし）" }, setRoute: "切り替える",
  funnel: "アクセスの段階別件数", allCases: "全案件", cases: "案件数", approvedNotMovedIn: "承認されたが入居していない", byRoute: "経路別",
  funnelNote: "記述的な件数です。経路の比較を因果的に読めるのは、案件を対応づけて経路に割り当てた場合だけです。",
  sim: "第1パネルの機構研究（合成データ）", simIntro: "補遺の第1パネルを、このプロジェクト独自のシードで再実装したものです。4波×160件の紹介、32シナリオ（在庫55/125、ドリフト、所有者による囲い込み、保証枠20/60、請求ショック）、11の介入。書籍の分布は完全には特定されていないため、表3とは数値が異なります。不変条件は厳密に成り立ちます。",
  seeds: "シード数", subset: "シナリオ", subset_: { all: "全32", scarce: "在庫が少ない（55/波）", ample: "在庫が多い（125/波）", capture: "囲い込みあり", drift: "正のドリフト", small_facility: "保証枠が小さい（20件分）", shock: "請求ショック" },
  arm: "介入", arm_: { ordinary: "通常の支援", individual: "個人の救済（静的）", temporal: "時間を考慮した救済", hold: "物件の保留", guarantee: "保証", hold_guarantee: "保留＋保証", cscs_unprotected: "CSCS（保護なし）", cscs_protected: "CSCS（保護あり）", staffed: "職員による契約", cscs_faster: "CSCS（2日早い）", cscs_slower: "CSCS（2日遅い）" },
  approvals: "承認", moveIns: "入居", gains: "増加", losses: "減少", net: "純増", guarantees: "保証", fundDenials: "資金による拒否", negative: "負の条件数", opCost: "運営者の費用（円）", actCost: "申請者の行動費用（円）", ownerFees: "所有者の手数料（円）",
  perReferrals: "640件の紹介あたりの平均。条件数", conditions: "件", invariants: "不変条件（M ≤ T ≤ A、G ≤ M、在庫、準備金、純増の恒等式）", violations: "件の違反",
  staffedSame: "職員による契約は保護ありCSCSと同一", platformCost: "1回あたりのプラットフォーム費用の差", yes: "はい", no: "いいえ",
  simNote: "増加と減少は通常の支援と対にした遷移であり、押し出しの連鎖ではありません。負の条件も残しています。運営者の費用にはガバナンス・法務・つなぎ住宅の費用を含みません。所有者の手数料は収入であって利益ではありません。",
  sixCase: "6件の成功、二通りの読み方（第I巻16章）", six_: { committed: "確保した上限額", reachable: "うち、もともと到達できた契約を覆う額", additional: "追加された契約", residual: "420万円の枠の残り" },
  sixNote: "同じ「6件成功」は、6件の追加契約である可能性もあります。成功数だけではどちらか分かりません。",
  run: "実行",
  ledger: "準備金の台帳", ledgerIntro: "準備金は支払いではありません。新しい保証には、流動資金から未決済の保証額を引いた残りが、その上限額以上必要です。請求は現金と保証額を同時に減らし、解除は保証額を解放します。スポンサーの撤退後は新しい保証を行わず、既存の保証は資金を保ったまま続きます。",
  notFunded: "流動資金が記録されていません。上限の制約だけが適用されます。", opening: "当初資金", topUps: "追加拠出", paidClaims: "支払った請求", runOff: "撤退後の請求（ランオフ）", liquid: "流動資金", outstanding: "未決済の保証額", headroom: "空き枠",
  committedGross: "確保した総額", released: "解除", denials: "拒否", den_: { headroom: "空き枠の不足", sponsor_exit: "スポンサー撤退後" },
  exited: "スポンサー撤退", fund: "資金を記録", kind: "種類", amount: "金額（円）", fundKind_: { opening: "当初資金", top_up: "追加拠出" }, exit: "スポンサーの撤退", reason: "理由",
  err_: {
    case_not_found: "案件が見つかりません。", guarantor_not_found: "保証主体が見つかりません。", already_recorded: "この状態はすでに記録されています。", evidence_required: "この状態には独立した証拠が必要です。",
    exit_already_recorded: "退去はすでに記録されています。", before_prerequisite: "前提となる状態より前の日付です。", no_open_lapse: "回復させる途切れがありません。",
    requires_approved: "先に（資金の裏づけのある）承認を記録してください。", requires_timely: "先に期限内の決定を記録してください。", requires_unit_offered: "先に物件の提示を記録してください。", requires_contract_signed: "先に契約締結を記録してください。",
    requires_moved_in: "先に入居を記録してください。", requires_retained_30: "先に30日後の居住を記録してください。", requires_support_lapsed: "先に途切れを記録してください。",
    sponsor_exited: "スポンサーは撤退しています。新しい保証はできません。", opening_exists: "当初資金はすでに記録されています。", reserve_headroom: "この上限額に必要な空き枠がありません。",
  },
};

export function rcDict(lang: Lang): RcDict {
  return lang === "ja" ? ja : en;
}

export function rcLabels(lang: Lang, d: RcDict, submit: string): FormLabels {
  return {
    submit,
    busy: lang === "ja" ? "送信中…" : "Sending…",
    error: lang === "ja" ? "送信できませんでした" : "Could not send",
    errors: { ...d.err_, forbidden: lang === "ja" ? "権限がありません。" : "You do not have permission.", validation: lang === "ja" ? "入力を確認してください。" : "Check the fields." },
  };
}
