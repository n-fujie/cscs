import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import { AppealForm } from "@/components/appeal-form";
import { SOURCES } from "@/lib/housing/sources";

export async function generateMetadata({ params }: PageProps<"/[lang]/appeal">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.appeal.title };
}

export default async function AppealPage({ params }: PageProps<"/[lang]/appeal">) {
  const { lang, d } = await pageLang(params);
  const referrals = SOURCES.filter((s) => s.category === "legal" || s.category === "credit" || s.id === "tmg-rental-consult")
    .map((s) => ({ name: s.name[lang], url: s.url }));
  return (
    <div className="narrow">
      <h1>{d.appeal.title}</h1>
      <p className="lead">{d.appeal.lead}</p>
      <p className="notice warn small">{d.appeal.disclaimer}</p>
      <AppealForm lang={lang} t={d.appeal} common={d.common} referrals={referrals} aiEnabled={process.env.AI_PROVIDER === "anthropic"} />
    </div>
  );
}
