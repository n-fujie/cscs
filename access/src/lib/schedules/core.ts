/**
 * Phase 11 §6 — Book I Appendix, Schedules A and B as structured forms.
 *
 * Schedule A ("Terms to Bind Before Enrollment") is a checklist of terms that a real agreement would have
 * to fix. This build records drafts of those terms only: nothing generated here is a contract, an offer
 * or a guarantee, nothing is signed or executed, and guarantee/finance functions remain suspended pending
 * legal review. Schedule B ("A Case Audit") records one case in seven steps.
 * Field lists follow the wording of the appendix item by item. A blank field is "not stated", never a
 * negative finding. Corrections create a new version with a reason; earlier versions remain readable.
 */

export type FieldDef = { key: string; en: string; ja: string };
export type Section = { key: string; en: string; ja: string; fields: FieldDef[] };
const f = (key: string, en: string, ja: string): FieldDef => ({ key, en, ja });

export const SCHEDULE_A: Section[] = [
  { key: "opportunity", en: "Opportunity", ja: "機会", fields: [
    f("resource", "Resource", "資源"), f("controlling_party", "Controlling party", "管理当事者"), f("eligible_inventory", "Eligible inventory", "対象在庫"),
    f("allocation_order", "Allocation order", "割当順序"), f("time_zone", "Time zone", "時間帯"), f("hold_duration", "Hold duration", "保留期間"),
    f("service_method", "Service method", "通知・送達方法"), f("acceptance_deadline", "Acceptance deadline", "受諾期限"),
    f("compensation_remedy", "Compensation and remedy for breach", "違反時の補償と救済"), f("extension_powers", "Powers to extend the interval and how they are exercised", "期間延長の権限とその行使方法")] },
  { key: "guarantee", en: "Guarantee", ja: "保証", fields: [
    f("issuer_beneficiary", "Issuer and beneficiary", "発行者と受益者"), f("scope_exclusions", "Scope and exclusions", "範囲と除外"), f("per_case_cap", "Per-case cap", "1件あたり上限"),
    f("aggregate_limit", "Aggregate limit", "総額上限"), f("reserve_custody", "Reserve custody", "準備金の保管"), f("claim_evidence", "Evidence for claims", "請求の証拠"),
    f("claim_window", "Claim window", "請求期間"), f("appeals", "Appeals", "不服申立て"), f("payout_dates", "Payout dates", "支払日"), f("recovery_limits", "Recovery limits", "求償の制限"),
    f("run_off", "Run-off authority", "ランオフ権限"), f("person_obligations", "Whether the person's obligations change when the fund pays", "基金が支払ったとき本人の義務が変わるか"),
    f("recovery_survives", "Whether any contractual right of recovery survives", "契約上の求償権が存続するか")] },
  { key: "review", en: "Review", ja: "審査", fields: [
    f("allowed_challenges", "Allowed challenges", "認められる異議"), f("representation", "Representation", "代理"), f("accessible_filing", "Accessible filing", "利用しやすい申立て方法"),
    f("neutral_reviewer", "Neutral reviewer", "中立的審査者"), f("decision_powers", "Decision powers", "決定権限"), f("ack_deadline", "Acknowledgment deadline", "受領確認の期限"),
    f("urgent_route", "Urgent route", "緊急経路"), f("escalation", "Escalation", "上申"), f("independent_review", "Independent review", "独立審査"),
    f("implementation_receipts", "Implementation receipts from each actor whose system must change", "システム変更が必要な各主体の実施受領証"),
    f("external_rights", "External rights and deadlines preserved", "保持される外部の権利と期限")] },
  { key: "disputed_expansion", en: "Disputed expansion", ja: "争いのある拡大", fields: [
    f("pause_representative", "Elected representative empowered to pause issuance", "発行停止の権限をもつ選出代表"), f("stop_enforcer", "Issuer that enforces the stop", "停止を執行する発行者"),
    f("reviewer_substitute", "Independent reviewer and substitute", "独立審査者とその代替"), f("notice_review_deadlines", "Notice and review deadlines", "通知と審査の期限"),
    f("protected_obligations", "Protected outstanding obligations", "保護される既存債務"), f("alternative_inventory", "Alternative inventory", "代替在庫"),
    f("bridge_funding", "Bridge funding and its duration", "つなぎ資金とその期間"), f("reopen_requirements", "Signatures and verification required to reopen", "再開に必要な署名と検証"),
    f("displaced_applicants", "Fate of applicants displaced during the pause", "停止中に押し出された申請者の扱い")] },
  { key: "data", en: "Data", ja: "データ", fields: [
    f("purpose", "Purpose", "目的"), f("roles", "Roles", "役割"), f("recipients", "Permitted recipients", "許可された受領者"), f("restricted", "Restricted material", "制限情報"),
    f("access_records", "Access records", "アクセス記録"), f("correction_propagation", "Correction propagation", "訂正の伝播"), f("retention", "Retention and legal preservation", "保存と法的保全"),
    f("deletion", "Deletion", "削除"), f("portability", "Portability", "移転可能性"), f("subcontracting", "Subcontracting", "再委託"), f("incident_response", "Incident response", "事故対応"),
    f("zero_share_proofs", "Proofs verifiable without sharing the eligibility evidence", "適格性の証拠を共有せずに検証できる証明")] },
  { key: "governance", en: "Governance", ja: "ガバナンス", fields: [
    f("membership", "Membership and affected-party standing", "構成員資格と影響を受ける者の当事者適格"), f("delegated_authority", "Attribution of delegated authority", "委任された権限の帰属"),
    f("amendment_procedure", "Amendment procedure", "改正手続"), f("quorum", "Quorum", "定足数"), f("dissent_urgent", "Terms for dissent and urgent protective action", "異議と緊急保護措置の条件"),
    f("conflicts", "Conflicts and recusal", "利益相反と回避"), f("sponsor_rights", "Sponsor rights", "スポンサーの権利"), f("continuity", "Continuity of existing commitments", "既存約束の継続"),
    f("publication", "Routine publication of aggregate outcomes", "集計結果の定期公表"), f("consultation_vs_consent", "Consultation distinguished from consent", "協議と同意の区別"),
    f("operative_signatories", "Signatories required to make an amendment operative", "改正を発効させる署名者")] },
];

export const SCHEDULE_B: Section[] = [
  { key: "event", en: "1. Closing event", ja: "1. 閉鎖事象", fields: [
    f("event", "Event that closed or threatened to close the opportunity", "機会を閉じた、または閉じかけた事象"), f("rule_version", "Rule version", "規則の版"),
    f("source", "Source", "情報源"), f("deployer", "Deployer", "運用者"), f("controlling_party", "Controlling party", "管理当事者")] },
  { key: "timing", en: "2. Knowledge and constraints", ja: "2. 認知と制約", fields: [
    f("first_knowable", "When the applicant could first know of the event", "申請者が事象を最初に知り得た時点"), f("would_expire", "When the opportunity would otherwise expire", "機会が本来失効する時点"),
    f("material_constraints", "Material constraints that affected participation", "参加に影響した物質的制約")] },
  { key: "challenge", en: "3. Challenge", ja: "3. 異議", fields: [
    f("challenge", "Challenge", "異議"), f("recipient", "Recipient", "受領者"), f("acknowledgment", "Acknowledgment", "受領確認"), f("decision", "Decision", "決定"),
    f("operative_changes", "Operative changes", "実施された変更"), f("disagreements", "Disagreements about the evidence (preserved)", "証拠をめぐる不一致（保持）")] },
  { key: "hold", en: "4. Hold, substitute or bridge", ja: "4. 保留・代替約束・つなぎ", fields: [
    f("measure", "Hold, substitute undertaking or bridge", "保留、代替約束、またはつなぎ"), f("obligor", "Obligor", "債務者"), f("spending_authority", "Spending authority", "支出権限"),
    f("cap", "Cap", "上限"), f("dates", "Dates", "日付"), f("delivery_proof", "Proof of actual delivery", "実際の提供の証明")] },
  { key: "final_state", en: "5. Final state", ja: "5. 最終状態", fields: [
    f("final_opportunity", "Final opportunity state", "機会の最終状態"), f("receipt", "Person's receipt of the resource", "本人による資源の受領"),
    f("replacement_or_restoration", "Equivalent replacement or original restoration (kept separate)", "同等代替か原状回復か（区別して記録）"),
    f("equivalence_assessor", "Who assessed equivalence", "同等性の評価者"), f("equivalence_criteria", "Criteria for equivalence", "同等性の基準")] },
  { key: "flows", en: "6. Money, time and work", ja: "6. 金銭・時間・労働", fields: [
    f("money", "Money across parties", "当事者間の金銭"), f("time", "Time across parties", "当事者間の時間"), f("work", "Work across parties", "当事者間の労働"),
    f("recourse_fees", "Recourse and fees", "求償と手数料"), f("residual_risk", "Residual risk", "残存リスク"), f("unpaid_labor", "Unpaid labor", "無償労働")] },
  { key: "follow_up", en: "7. Follow-up", ja: "7. 追跡", fields: [
    f("survives", "Whether the resource and revised rule survive the agreed follow-up period", "資源と改正規則が合意した追跡期間を存続したか"),
    f("removed_dependencies", "Dependencies removed", "除去された依存"), f("introduced_dependencies", "Dependencies introduced", "新たに生じた依存"), f("who_can_change", "Who can change them", "それを変更できる者")] },
];

export const SCHEDULES = { A: SCHEDULE_A, B: SCHEDULE_B } as const;
export type ScheduleKind = keyof typeof SCHEDULES;
export const ALL_KEYS: Record<ScheduleKind, string[]> = {
  A: SCHEDULE_A.flatMap((s) => s.fields.map((x) => `${s.key}.${x.key}`)),
  B: SCHEDULE_B.flatMap((s) => s.fields.map((x) => `${s.key}.${x.key}`)),
};

/** Refuses unknown fields (no person score, ranking or employment field can be smuggled in). */
export function contentProblems(kind: ScheduleKind, content: Record<string, string>): string[] {
  const allowed = new Set(ALL_KEYS[kind]);
  return Object.keys(content).filter((k) => !allowed.has(k)).map((k) => `unknown_field:${k}`);
}

/** Per section: stated and not stated. "Not stated" is not a negative finding. */
export function completeness(kind: ScheduleKind, content: Record<string, string>) {
  return SCHEDULES[kind].map((s) => {
    const keys = s.fields.map((x) => `${s.key}.${x.key}`);
    const stated = keys.filter((k) => (content[k] ?? "").trim() !== "");
    return { section: s.key, stated: stated.length, of: keys.length, notStated: keys.filter((k) => !stated.includes(k)) };
  });
}

/** Field-level differences between two versions, for the correction history. */
export function diffVersions(prev: Record<string, string>, next: Record<string, string>) {
  const keys = [...new Set([...Object.keys(prev), ...Object.keys(next)])].sort();
  return keys.filter((k) => (prev[k] ?? "") !== (next[k] ?? "")).map((k) => ({ field: k, before: prev[k] ?? "", after: next[k] ?? "" }));
}

export const NOT_BINDING = {
  en: "Draft for discussion only. Not a contract, offer, guarantee or legal advice. Nothing here is signed or executed by this application. Guarantee, payment and legal services are suspended pending legal review.",
  ja: "検討用の草案です。契約、申込み、保証、法的助言ではありません。本アプリは何も署名・執行しません。保証・決済・法律サービスは法務確認まで停止しています。",
};
