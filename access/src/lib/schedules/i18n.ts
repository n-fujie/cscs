export const SCH_T = {
  en: {
    title: "Book I Appendix: Schedules A and B", A: "Schedule A — Terms to bind before enrollment", B: "Schedule B — A case audit",
    intro: "Structured forms following the appendix item by item. Drafts and case records only. A blank field is recorded as not stated, never as a negative finding. Corrections keep every earlier version. Documents are visible only to their author.",
    create: "New document", code: "Code", kind: "Schedule", title_: "Title", dataKind: "Data kind", none: "No documents yet.", version: "Version", updated: "Updated",
    stated: "stated", notStated: "Not stated", correct: "Save correction (new version)", reason: "Reason for the correction", history: "Correction history", initial: "Initial version",
    print: "Print / save as PDF", printView: "Print view", back: "Schedules", field: "Field", before: "Before", after: "After", completeness: "Completeness by section",
    dk: { constructed: "constructed", fictional: "fictional", real: "real case (private to you)" },
  },
  ja: {
    title: "第I巻付録：別表AとB", A: "別表A — 登録前に拘束すべき条件", B: "別表B — 事案監査",
    intro: "付録の項目に沿った構造化フォームです。草案と事案記録のみを扱います。空欄は「記載なし」として記録され、否定的所見にはなりません。訂正しても以前の版はすべて残ります。文書は作成者本人にのみ表示されます。",
    create: "新規文書", code: "コード", kind: "別表", title_: "表題", dataKind: "データ種別", none: "まだ文書がありません。", version: "版", updated: "更新",
    stated: "記載", notStated: "記載なし", correct: "訂正を保存（新しい版）", reason: "訂正の理由", history: "訂正履歴", initial: "初版",
    print: "印刷／PDFとして保存", printView: "印刷用表示", back: "別表", field: "項目", before: "訂正前", after: "訂正後", completeness: "節ごとの記載状況",
    dk: { constructed: "構成データ", fictional: "架空", real: "実事案（本人のみ閲覧）" },
  },
};
export const schT = (lang: string) => (lang === "ja" ? SCH_T.ja : SCH_T.en);
