import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import { CasesApp } from "@/components/cases-app";

export async function generateMetadata({ params }: PageProps<"/[lang]/cases">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.cases.title };
}

export default async function CasesPage({ params }: PageProps<"/[lang]/cases">) {
  const { lang, d } = await pageLang(params);
  return (
    <>
      <h1>{d.cases.title}</h1>
      <p className="lead">{d.cases.lead}</p>
      <p className="muted small">{d.cases.storageNote}</p>
      <CasesApp lang={lang} t={d.cases} clocksT={d.clocks} common={d.common} />
    </>
  );
}
