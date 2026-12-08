import type { Metadata } from "next";
import { Suspense } from "react";
import { pageLang } from "@/lib/page";
import { OperatorSection } from "@/components/mode-banner";

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.legal.privacy };
}

const C = {
  ja: [
    ["この方針の位置づけ", "CSCS Access（研究開発版）における情報の取扱いを説明します。本方針は草案であり、公開運用の前に専門家による確認を予定しています。運営者情報と問い合わせ先は確定後に記載します。"],
    ["端末内だけに保存する情報", "「記録」画面の審査記録・期限・メモ、表示設定は、利用者の端末のブラウザ（localStorage）にのみ保存され、サーバーには送信されません。設定画面から書き出し・読み込み・全削除ができます。"],
    ["匿名アンケート", "回答内容と回答日（時刻なし）のみを保存します。氏名・連絡先・IPアドレスは保存しません。重複回答を防ぐため、端末で作った無作為な値をハッシュ化して保存しますが、個人の特定には使いません。統計は5件未満の集計を公開しません。保存期間は3年です。"],
    ["制度の問題の報告", "報告の種類・地域（任意）・本文と日付を保存します。本文は公開せず、件数のみ公開します。個人や会社を特定できる情報を書かないでください。保存期間は3年です。"],
    ["法人向け提携・デモ申請", "法人名・種別・担当者名・メールアドレス・相談内容を、返信のためにだけ使い、1年後に削除します。"],
    ["異議申立て文書の作成", "入力内容は文書の生成のためにだけ使い、保存しません。AIによる整形を選んだ場合に限り、電話番号・メールアドレス・郵便番号・番号らしき数字を伏せ字にしたうえで、外部のAIサービス（Anthropic）または運営者のサーバー上のAIモデルに送信します。どちらを使うかは運営者の設定によります。AI機能が設定されていない環境では送信しません。"],
    ["研究補助AI", "研究補助機能は運営者のサーバー上で動くAIモデルだけを使い、外部のAIサービスには送信しません。入力した資料は保存せず、その要約値（ハッシュ）とAIの出力だけを、未検証の推論として本人だけが見られる形で保存します。AIは不正の認定、犯罪予測、人物の採点・順位付け、信用による排除を行いません。"],
    ["法人向けシステム（研究用デモ）", "案件には案件番号のみを使い、申請者の氏名・本人確認書類・銀行口座・信用情報機関の開示報告書・詳細な債務情報は収集しません。法人ごとにデータを分離し、権限に応じてアクセスを制限し、操作を監査ログに記録します。異議申立てを行ったことを、将来の不利益な評価材料として使用することを禁止します。"],
    ["第三者提供・目的外利用", "法令に基づく場合を除き、本人の同意なく個人情報を第三者に提供しません。個人情報の販売、信用情報の広告利用は行いません。"],
    ["安全管理", "通信の暗号化（HTTPS）、パスワードのハッシュ化、権限別アクセス制御、操作監査ログ、保存期間の制限を行います。データベースの保存時暗号化はホスティング事業者の機能を利用します。"],
  ],
  en: [
    ["About this policy", "This explains how CSCS Access (research build) handles information. It is a draft and will be reviewed by experts before public operation. Operator details and a contact address will be added once confirmed."],
    ["Kept only on your device", "Screening records, deadlines, notes and display settings on the Cases screen are saved only in your browser (localStorage) on your device and are never sent to the server. You can export, import or delete everything from Settings."],
    ["Anonymous survey", "Only your answers and the date (no time) are saved. No name, contact details or IP address is saved. To prevent duplicate answers, a random value created on your device is stored in hashed form; it is never used to identify you. Totals under 5 responses are never shown. Answers are kept for 3 years."],
    ["Reports of institutional problems", "The report type, area (optional), text and date are saved. Texts are not published; only counts are. Please do not include anything that identifies a person or company. Reports are kept for 3 years."],
    ["Partnership and demo requests", "Organisation name and type, contact name, email and message are used only to reply, and are deleted after one year."],
    ["Appeal letter drafting", "What you enter is used only to produce the letter and is not saved. Only if you choose AI polishing is the text sent, after phone numbers, email addresses, postcodes and number-like strings are masked, to an external AI service (Anthropic) or to an AI model on the operator's own server, as the operator has configured. Where AI is not configured, nothing is sent."],
    ["Research assistance AI", "Research assistance uses only an AI model running on the operator's server; nothing is sent to outside AI services. The material you enter is not stored: only its hash and the model's output are kept, as unverified inference visible only to you. The AI does not find fraud, predict crime, score or rank people, or exclude anyone on credit."],
    ["Institutional system (research demo)", "Cases use a reference code only. Applicants' names, ID documents, bank accounts, credit-bureau reports and detailed debt information are not collected. Data is separated by organisation, access is limited by role, and every action is recorded in an audit log. Using the fact that someone appealed against them in a later assessment is prohibited."],
    ["Sharing and other uses", "Personal information is not given to third parties without consent, except where the law requires it. We do not sell personal information or use credit information for advertising."],
    ["Security", "We use encrypted connections (HTTPS), hashed passwords, role-based access control, audit logs and limited retention. Encryption of stored data relies on the hosting provider."],
  ],
};

export default async function PrivacyPage({ params }: PageProps<"/[lang]/privacy">) {
  const { lang, d } = await pageLang(params);
  return (
    <div className="narrow">
      <h1>{d.legal.privacy}</h1>
      <p className="notice warn small">{lang === "ja" ? "草案（法的確認前）" : "Draft (not yet legally reviewed)"}</p>
      <Suspense fallback={null}><OperatorSection lang={lang} /></Suspense>
      {C[lang].map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}
    </div>
  );
}
