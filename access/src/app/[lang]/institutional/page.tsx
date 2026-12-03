import type { Metadata } from "next";
import Link from "next/link";
import { pageLang } from "@/lib/page";
import { DemoRequestForm } from "@/components/demo-request-form";

export async function generateMetadata({ params }: PageProps<"/[lang]/institutional">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.institutional.title };
}

export default async function InstitutionalPage({ params }: PageProps<"/[lang]/institutional">) {
  const { lang, d } = await pageLang(params);
  const t = d.institutional;
  return (
    <div className="narrow">
      <p><span className="badge">{d.common.demoBadge}</span></p>
      <h1>{t.title}</h1>
      <p className="lead">{t.lead}</p>
      <ul>{t.features.map((f) => <li key={f}>{f}</li>)}</ul>
      <p><Link className="btn secondary" href={`/${lang}/login`}>{t.demoLogin}</Link></p>
      <h2>{t.pricingTitle}</h2>
      <p className="notice warn small">{t.pricingNote}</p>
      <table className="table"><tbody>{t.plans.map(([n, p]) => <tr key={n}><td>{n}</td><td>{p}</td></tr>)}</tbody></table>
      <p className="small">{t.notOffered}</p>
      <h2>{t.demoTitle}</h2>
      <p className="muted small">{t.demoLead}</p>
      <DemoRequestForm t={t} common={d.common} />
    </div>
  );
}
