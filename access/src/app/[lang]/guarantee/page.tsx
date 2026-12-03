import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import { GuaranteeSim } from "@/components/guarantee-sim";

export async function generateMetadata({ params }: PageProps<"/[lang]/guarantee">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.guarantee.title };
}

export default async function GuaranteePage({ params }: PageProps<"/[lang]/guarantee">) {
  const { lang, d } = await pageLang(params);
  return (
    <div className="narrow">
      <p><span className="badge synthetic">{d.common.syntheticBadge}</span></p>
      <h1>{d.guarantee.title}</h1>
      <p className="lead">{d.guarantee.lead}</p>
      <GuaranteeSim lang={lang} t={d.guarantee} />
    </div>
  );
}
