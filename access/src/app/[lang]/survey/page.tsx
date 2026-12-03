import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import { SurveyForm } from "@/components/survey-form";

export async function generateMetadata({ params }: PageProps<"/[lang]/survey">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.survey.title };
}

export default async function SurveyPage({ params }: PageProps<"/[lang]/survey">) {
  const { d } = await pageLang(params);
  return (
    <div className="narrow">
      <h1>{d.survey.title}</h1>
      <p className="lead">{d.survey.lead}</p>
      <SurveyForm t={d.survey} common={d.common} />
    </div>
  );
}
