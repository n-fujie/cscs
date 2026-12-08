import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { RsNav } from "@/components/rsrs/rs-nav";
import { rsDict, rsLabels } from "@/lib/rsrs/i18n";
import { listProblems } from "@/lib/rsrs/store";
import { PATTERNS } from "@/lib/rsrs/core";

async function Overview({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = rsDict(lang);
  const problems = await listProblems();
  return (
    <>
      <h1>{d.nav.overview}</h1>
      <RsNav lang={lang} d={d} active="overview" />
      <p>{d.intro}</p>
      <section className="card">
        <h2>{d.limits}</h2>
        <ul>{d.limit_.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <h2>{d.problems}</h2>
      {problems.length === 0 && <p className="muted">{d.none}</p>}
      <ul>{problems.map((p) => (
        <li key={p.id}><Link href={`/${lang}/rcs/rsrs/${p.id}`}>{p.title}</Link> <span className="small muted">{p.code}</span> · {label(d.pstat_, p.status)} · {p.completed}/{p.operations} {d.completedN} · {when(p.interval_start, lang)} – {when(p.interval_end, lang)} · {label(d.dk_, p.data_kind)}</li>
      ))}</ul>
      <ActionForm endpoint="/api/v1/rsrs/problems" labels={rsLabels(labels(t), d, d.newProblem)} title={d.newProblem} fields={[
        { name: "code", label: d.code, type: "text", required: true, placeholder: "PRB-1" }, { name: "title", label: d.title, type: "text", required: true },
        { name: "question", label: d.question, type: "textarea", required: true }, { name: "budget", label: d.budget, type: "number", min: 0, required: true },
        { name: "intervalStart", label: d.intervalStart, type: "datetime", required: true }, { name: "intervalEnd", label: d.intervalEnd, type: "datetime", required: true },
        { name: "authority", label: d.authority, type: "text", required: true }, { name: "policy", label: d.policy, type: "select", options: opts(d.pol_), defaultValue: "integration_first" },
        { name: "contractCode", label: d.contractCode, type: "text", placeholder: "RS-STD" }, { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dk_) },
      ]} />
      <h2>{d.taxonomy}</h2>
      <table className="small">
        <thead><tr><th>{d.pattern}</th><th>{d.example}</th><th>{d.validation}</th></tr></thead>
        <tbody>{PATTERNS.map((p) => <tr key={p}><td>{d.pat_[p]}</td><td>{d.patTable[p].example}</td><td>{d.patTable[p].validation}</td></tr>)}</tbody>
      </table>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Overview params={params} /></Suspense>;
}
