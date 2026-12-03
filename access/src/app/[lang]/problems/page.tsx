import type { Metadata } from "next";
import { pageLang } from "@/lib/page";

export async function generateMetadata({ params }: PageProps<"/[lang]/problems">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.problems.title };
}

const RESEARCH = {
  ja: [
    "共同保証の財務的持続可能性",
    "損失・債務・法的責任の配分",
    "保証による利益が資産所有者に回収される可能性",
    "機会の保全によって別の申請者が排除される可能性",
    "最も支援を必要とする人々が参加できない問題",
    "人間による再審査が新たな差別を生産する問題",
    "共同保証が相互監視や返済圧力へ変質する危険性",
    "異議申立ての記録が監視基盤へ転化する危険性",
    "CSCS自身が新たな信用評価権力になる危険性",
    "ソフトウェアが既存の契約・人的支援以上の有効性を持つかという問題",
    "AIによる判断速度に対抗できる制度的介入速度",
    "研究資金や主要な提携主体が失われた場合の持続可能性",
  ],
  en: [
    "Whether collective guarantees are financially sustainable",
    "How losses, debts and legal liability are distributed",
    "Whether the benefit of guarantees ends up captured by property owners",
    "Whether preserving an opportunity excludes another applicant",
    "Whether the people who most need support are unable to take part",
    "Whether human re-review produces new discrimination",
    "Whether collective guarantees turn into mutual surveillance or pressure to repay",
    "Whether appeal records turn into surveillance infrastructure",
    "Whether CSCS itself becomes a new credit-scoring power",
    "Whether software is any more effective than existing contracts and human support",
    "Whether institutional intervention can be fast enough to counter the speed of AI decisions",
    "Whether CSCS can survive the loss of research funding or key partners",
  ],
};

const APP = {
  ja: {
    title: "このアプリで未実装・未確認のこと",
    items: [
      "実際の保証引受け・資金募集・保証料徴収・債務負担（法的確認まで有効化しません）",
      "法人向けの決済（料金は事業仮説で、お支払いはできません）",
      "不動産仲介・法律事務・信用情報の利用・家賃保証業務（日本の現行法と許認可を専門家と確認するまで開放しません）",
      "MHEG 12条件の本文（未提供のため、評価の枠組みのみ実装）",
      "AI エージェントによる制度的代理行為（未実装）",
      "雇用・社会保障・金融への拡張（設計上は可能ですが、未実装）",
      "制度変更の持続性の長期測定（記録の仕組みのみ実装）",
      "住宅支援情報の自動更新（公式ページを人が確認し、最終確認日を表示しています）",
      "実在する提携法人・利用者・入居実績はありません。表示中の数値の多くは合成データです。",
    ],
  },
  en: {
    title: "What this app does not do yet, or has not verified",
    items: [
      "Real guarantee underwriting, fundraising, guarantee fees or taking on debt (not enabled until legally reviewed)",
      "Payments for institutions (prices are business hypotheses; nothing can be paid)",
      "Brokering housing, legal services, using credit information, or rent-guarantee business (not opened until Japanese law and licensing are checked with experts)",
      "The text of the 12 MHEG conditions (not yet supplied; only the assessment structure is built)",
      "Institutional action by AI agents on a person's behalf (not implemented)",
      "Extension to employment, social security and finance (the design allows it; not implemented)",
      "Long-term measurement of whether rule changes last (only the recording is built)",
      "Automatic updates of housing-support information (a person checks the official pages; the last-checked date is shown)",
      "There are no real partner organisations, users or move-ins. Most numbers shown are synthetic.",
    ],
  },
};

export default async function ProblemsPage({ params }: PageProps<"/[lang]/problems">) {
  const { lang, d } = await pageLang(params);
  return (
    <div className="narrow">
      <h1>{d.problems.title}</h1>
      <p className="lead">{lang === "ja" ? "CSCSは完成済みの社会制度ではありません。以下の問題を実証的に検証する必要があります。" : "CSCS is not a finished social institution. These problems still have to be tested empirically."}</p>
      <ol>{RESEARCH[lang].map((x) => <li key={x} style={{ margin: "8px 0" }}>{x}</li>)}</ol>
      <p className="thesis">{lang === "ja" ? "実証結果によっては、システムの一部を停止・縮小・解体することも研究上の正当な成果とします。" : "Depending on the results, stopping, scaling down or dismantling parts of the system counts as a legitimate research outcome."}</p>
      <h2>{APP[lang].title}</h2>
      <ul>{APP[lang].items.map((x) => <li key={x} style={{ margin: "8px 0" }}>{x}</li>)}</ul>
      <p className="small muted">
        {lang === "ja" ? "出典：" : "Source: "}
        <a href="https://philpapers.org/rec/FUJCSC" target="_blank" rel="noopener noreferrer">Credit Score Communism System (CSCS): Collective Intervention in AI Scoring and the Operational Intervals of the Marx and Arendt Machines (Naoto Fujie, 2026)</a>
      </p>
    </div>
  );
}
