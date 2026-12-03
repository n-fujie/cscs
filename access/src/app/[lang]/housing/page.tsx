import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import { HousingFinder } from "@/components/housing-finder";
import { LAST_CHECKED, SOURCES } from "@/lib/housing/sources";

export async function generateMetadata({ params }: PageProps<"/[lang]/housing">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.housing.title };
}

export default async function HousingPage({ params }: PageProps<"/[lang]/housing">) {
  const { lang, d } = await pageLang(params);
  return (
    <div className="narrow">
      <h1>{d.housing.title}</h1>
      <p className="lead">{d.housing.lead}</p>
      <HousingFinder lang={lang} sources={SOURCES} t={d.housing} common={{ source: d.common.source, lastChecked: d.common.lastChecked, openLink: d.common.openLink }} lastChecked={LAST_CHECKED} />
    </div>
  );
}
