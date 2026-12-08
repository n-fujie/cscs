import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { AtNav } from "@/components/atlas/at-nav";
import { qaDict, qaLabels } from "@/lib/atlas/i18n";
import { listInvestigations } from "@/lib/atlas/store";
import { FEATURES, FEATURE_SCOPE, HYPOTHETICAL_UNLESS_DOCUMENTED, MS_LEVELS } from "@/lib/atlas/core";

async function Overview({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = qaDict(lang);
  const rows = await listInvestigations();
  return (
    <>
      <h1>{d.nav.overview}</h1>
      <AtNav lang={lang} d={d} active="overview" />
      <p>{d.intro}</p>
      <section className="card">
        <h2>{d.limits}</h2>
        <ul>{d.limit_.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>

      <h2>{d.investigations}</h2>
      {rows.length === 0 ? <p className="muted">{d.none}</p> : (
        <table className="small">
          <thead><tr><th>{d.code}</th><th>{d.targetService}</th><th>{d.technologyContrast}</th><th>{d.quantumExecution}</th><th>{d.claimsCount}</th><th>{d.depsCount}</th><th>{d.dataKind}</th><th></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><Link href={`/${lang}/rcs/atlas/${r.id}`}>{r.code}</Link></td><td>{r.target_service}</td><td>{r.technology_contrast}</td>
              <td>{label(d.qe_, r.quantum_execution)}</td><td>{r.claims}</td><td>{r.dependencies}</td><td>{label(d.dk_, r.data_kind)}</td><td className="muted">{when(r.created_at, lang)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <ActionForm endpoint="/api/v1/atlas/investigations" labels={qaLabels(labels(t), d, d.newInvestigation)} title={d.newInvestigation} fields={[
        { name: "code", label: d.code, type: "text", required: true, placeholder: "QA-1" },
        { name: "targetService", label: d.targetService, type: "textarea", required: true }, { name: "technologyContrast", label: d.technologyContrast, type: "textarea", required: true },
        { name: "task", label: d.task, type: "text", required: true }, { name: "intervalLabel", label: d.intervalLabel, type: "text", required: true },
        { name: "boundary", label: d.boundary, type: "text", required: true },
        { name: "quantumExecution", label: d.quantumExecution, type: "select", options: opts(d.qe_) }, { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dk_) },
      ]} />

      <section className="card">
        <h2>{d.atlasTitle}</h2>
        <table className="small"><tbody>{MS_LEVELS.map((m) => (
          <tr key={m}><th>{m}</th><td>{d.ms_[m]}{HYPOTHETICAL_UNLESS_DOCUMENTED.includes(m) ? <span className="muted"> ({d.hypothetical})</span> : null}</td><td>{d.msOp_[m]}</td><td className="muted">{d.msTest_[m]}</td></tr>
        ))}</tbody></table>
        <p className="small muted">{d.atlasNote}</p>
      </section>
      <section className="card">
        <h2>{d.regTitle}</h2>
        <table className="small">
          <thead><tr><th></th><th>{d.feature}</th><th>{d.scope}</th><th></th></tr></thead>
          <tbody>{FEATURES.map((f) => <tr key={f}><th>{f}</th><td>{d.feat_[f]}</td><td>{FEATURE_SCOPE[f]}</td><td className="muted">{d.featTest_[f]}</td></tr>)}</tbody>
        </table>
        <p className="small muted">{d.regNote}</p>
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Overview params={params} /></Suspense>;
}
