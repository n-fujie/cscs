/**
 * Operator details (Phase 10 §7). Nothing here is invented: every field comes from the environment and
 * shows as "not yet decided" until the operator supplies it. Public Service mode refuses to start while
 * any required field is missing (see mode.ts).
 */
export type OperatorField = { key: string; env: string; ja: string; en: string; required: boolean };

export const OPERATOR_FIELDS: OperatorField[] = [
  { key: "name", env: "OPERATOR_NAME", ja: "運営者（法人名または氏名）", en: "Operator (organisation or person)", required: true },
  { key: "address", env: "OPERATOR_ADDRESS", ja: "所在地", en: "Address", required: true },
  { key: "representative", env: "OPERATOR_REPRESENTATIVE", ja: "代表者", en: "Representative", required: true },
  { key: "controller", env: "OPERATOR_DATA_CONTROLLER", ja: "個人情報の取扱責任者", en: "Person responsible for personal data", required: true },
  { key: "contact", env: "OPERATOR_CONTACT_EMAIL", ja: "問い合わせ窓口（開示・訂正・利用停止等の請求を含む）", en: "Contact (including requests for disclosure, correction or suspension of use)", required: true },
  { key: "hosting", env: "OPERATOR_HOSTING", ja: "保存先・委託先（ホスティング、メール送信、バックアップ）", en: "Where data is stored and processors used (hosting, mail, backups)", required: true },
  { key: "jurisdiction", env: "OPERATOR_JURISDICTION", ja: "準拠法・管轄裁判所", en: "Governing law and court", required: false },
];

export function operatorDetails() {
  return OPERATOR_FIELDS.map((f) => ({ ...f, value: process.env[f.env]?.trim() || null }));
}

/** Labels of required fields still missing (English, for logs and health). */
export const operatorGaps = () => operatorDetails().filter((f) => f.required && !f.value).map((f) => f.en);
