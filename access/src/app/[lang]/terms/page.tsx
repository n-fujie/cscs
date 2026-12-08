import type { Metadata } from "next";
import { Suspense } from "react";
import { pageLang } from "@/lib/page";
import { OperatorSection } from "@/components/mode-banner";

export async function generateMetadata({ params }: PageProps<"/[lang]/terms">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.legal.terms };
}

const C = {
  ja: [
    ["研究開発版であること", "CSCS Access は研究・制度設計・実証開発のためのプロジェクトです。稼働中の金融サービス、融資事業、信用保証会社、不動産仲介業ではありません。"],
    ["提供しないこと", "保証の引受け、資金の募集・受け払い、保証料の徴収、不動産の仲介、個別の法律相談・代理交渉・紛争対応は行いません。これらは、日本の現行法と必要な許認可・契約条件を専門家と確認するまで開放しません。"],
    ["情報の正確さ", "住宅支援制度の情報は公式ページを確認して掲載し、最終確認日を表示していますが、変更されている場合があります。利用資格や入居できることを保証しません。必ず各窓口で確認してください。"],
    ["文書作成の補助", "異議申立て文書は一般的なひな形です。送付するかどうか、内容が適切かは利用者ご自身で判断し、必要に応じて専門家にご相談ください。"],
    ["合成データ", "研究ダッシュボード、共同保証シミュレーター、法人向けデモの数値の多くは合成データであり、実績ではありません。画面上で区別して表示します。"],
    ["評価しないこと", "本アプリは利用者を単一の信用指数で分類・序列化しません。投稿の人気・件数・信用状態による並べ替えもしません。"],
  ],
  en: [
    ["A research build", "CSCS Access is a research, institutional-design and pilot-development project. It is not an operating financial service, lender, credit-guarantee company or property broker."],
    ["What it does not provide", "It does not issue guarantees, raise or handle money, charge guarantee fees, broker property, or give individual legal advice, negotiate or handle disputes. None of this will be opened until Japanese law, licensing and contract terms have been checked with experts."],
    ["Accuracy", "Housing-support information is taken from official pages and shows the date it was last checked, but it may have changed. Nothing listed guarantees eligibility or housing. Always confirm with the office."],
    ["Writing help", "Appeal letters are general templates. Whether to send one and whether it fits your situation is your decision; consult an expert when needed."],
    ["Synthetic data", "Most numbers in the research dashboard, the guarantee simulator and the institutional demo are synthetic, not results. They are marked as such on screen."],
    ["No scoring", "The app never sorts or ranks users by a single credit index, and never ranks posts by popularity, volume or credit status."],
  ],
};

export default async function TermsPage({ params }: PageProps<"/[lang]/terms">) {
  const { lang, d } = await pageLang(params);
  return (
    <div className="narrow">
      <h1>{d.legal.terms}</h1>
      <p className="notice warn small">{lang === "ja" ? "草案（法的確認前）" : "Draft (not yet legally reviewed)"}</p>
      <Suspense fallback={null}><OperatorSection lang={lang} /></Suspense>
      {C[lang].map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}
    </div>
  );
}
