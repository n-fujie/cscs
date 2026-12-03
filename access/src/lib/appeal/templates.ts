/**
 * Deterministic letter templates. They always work, with or without an AI provider.
 * Personal details are left as handwritten blanks; the app never asks for them.
 * The templates request information or a review. They make no legal claims.
 */

export type AppealType = "reason_inquiry" | "credit_correction" | "re_review" | "alternative_documents";

export type AppealFields = {
  recipient: string;
  applicationDate?: string;
  refusalDate?: string;
  property?: string;
  facts?: string;
  alternatives?: string;
  requestedBy?: string;
};

function jaDate(iso?: string): string {
  if (!iso) return "　　年　　月　　日";
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

function enDate(iso?: string): string {
  if (!iso) return "__________";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

const clean = (s?: string) => (s ?? "").trim();

export function draftJa(type: AppealType, f: AppealFields): string {
  const head = [`${clean(f.recipient) || "（宛先）"} 御中`, "", `${jaDate()}`, "", "氏名：＿＿＿＿＿＿＿＿（手書き）", "連絡先：＿＿＿＿＿＿＿＿（手書き）", ""];
  const ref = [
    `申込日：${jaDate(f.applicationDate)}`,
    `審査結果の通知日：${jaDate(f.refusalDate)}`,
    `申込・物件の識別：${clean(f.property) || "＿＿＿＿＿＿"}`,
  ];
  const facts = clean(f.facts) ? ["", "【経緯】", clean(f.facts)] : [];
  const by = clean(f.requestedBy) ? `${jaDate(f.requestedBy)}までに` : "可能な範囲で早めに";
  const tail = ["", "お手数をおかけしますが、よろしくお願いいたします。", "", "以上"];

  switch (type) {
    case "reason_inquiry":
      return [...head, "件名：入居審査の結果に関する理由のご照会", "", "下記の申込について、審査の結果を受け取りました。今後の住まい探しと再申込の準備のため、差し支えのない範囲で、審査で考慮された事項と、結果を見直していただくために必要な条件・書類をお知らせください。", "", "【申込の内容】", ...ref, ...facts, "", `${by}、書面またはメールでご回答いただけますと幸いです。`, ...tail].join("\n");
    case "credit_correction":
      return [...head, "件名：登録されている信用情報の確認と訂正のお願い", "", "開示を受けた信用情報に、事実と異なると考えられる内容がありました。内容をご確認のうえ、誤りであれば訂正をお願いいたします。", "", "【事実と異なると考える内容】", clean(f.facts) || "（開示結果のどの項目が、どのように事実と異なるかを書いてください）", "", "【根拠となる資料】", clean(f.alternatives) || "（完済証明・領収書などの写しを同封します）", "", `${by}、調査の結果をお知らせください。`, ...tail].join("\n");
    case "re_review":
      return [...head, "件名：入居審査の再審査のお願い", "", "下記の申込について審査の結果を受け取りましたが、状況に変化があったため、再審査をお願いしたくご連絡いたしました。", "", "【申込の内容】", ...ref, ...facts, "", "【追加で提出できる資料】", clean(f.alternatives) || "（例：収入を示す資料、支援機関の支援計画）", "", `再審査が可能かどうか、また必要な書類について、${by}お知らせください。`, ...tail].join("\n");
    case "alternative_documents":
      return [...head, "件名：代替書類による審査のご検討のお願い", "", "ご指定の書類のうち、提出が難しいものがあります。代わりに次の書類を提出できますので、これらでの審査をご検討いただけないでしょうか。", "", "【申込の内容】", ...ref, "", "【提出できる代替書類】", clean(f.alternatives) || "（例：入金記録、業務委託契約書、確定申告書の控え、預貯金の残高）", ...facts, "", `ご検討の可否について、${by}お知らせください。`, ...tail].join("\n");
  }
}

export function draftEn(type: AppealType, f: AppealFields): string {
  const head = [`To: ${clean(f.recipient) || "(recipient)"}`, "", `Date: ${enDate()}`, "", "Name: ______________ (write by hand)", "Contact: ______________ (write by hand)", ""];
  const ref = [
    `Application date: ${enDate(f.applicationDate)}`,
    `Date of screening result: ${enDate(f.refusalDate)}`,
    `Application or property reference: ${clean(f.property) || "__________"}`,
  ];
  const facts = clean(f.facts) ? ["", "Background:", clean(f.facts)] : [];
  const by = clean(f.requestedBy) ? `by ${enDate(f.requestedBy)}` : "as soon as you reasonably can";
  const tail = ["", "Thank you for your time.", "", "Yours sincerely,"];

  switch (type) {
    case "reason_inquiry":
      return [...head, "Re: Request for the reasons behind a tenancy screening decision", "", "I have received the screening result for the application below. So that I can look for housing and prepare to apply again, please tell me, as far as you are able, what was taken into account and what conditions or documents would allow the decision to be reconsidered.", "", "Application:", ...ref, ...facts, "", `I would be grateful for a reply in writing or by email ${by}.`, ...tail].join("\n");
    case "credit_correction":
      return [...head, "Re: Request to check and correct registered credit information", "", "The credit information disclosed to me contains an entry that I believe is not accurate. Please investigate it and, if it is wrong, correct it.", "", "What I believe is inaccurate:", clean(f.facts) || "(Describe which item in the disclosure is wrong and how.)", "", "Supporting documents:", clean(f.alternatives) || "(Copies of repayment certificates or receipts are enclosed.)", "", `Please let me know the outcome of your investigation ${by}.`, ...tail].join("\n");
    case "re_review":
      return [...head, "Re: Request for a re-review of a tenancy screening", "", "I have received the screening result for the application below. My circumstances have changed, so I am writing to ask for a re-review.", "", "Application:", ...ref, ...facts, "", "Additional documents I can provide:", clean(f.alternatives) || "(e.g. proof of income, a support organisation's support plan)", "", `Please let me know ${by} whether a re-review is possible and which documents you need.`, ...tail].join("\n");
    case "alternative_documents":
      return [...head, "Re: Request to consider alternative documents", "", "Some of the documents you asked for are difficult for me to provide. I can provide the documents below instead. Would you consider screening my application on that basis?", "", "Application:", ...ref, "", "Alternative documents I can provide:", clean(f.alternatives) || "(e.g. bank deposit records, service contracts, tax return copies, savings balance)", ...facts, "", `Please let me know ${by} whether this is possible.`, ...tail].join("\n");
  }
}

export function draft(lang: "ja" | "en", type: AppealType, f: AppealFields): string {
  return lang === "en" ? draftEn(type, f) : draftJa(type, f);
}
