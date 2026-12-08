import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { PoNav } from "@/components/protection/po-nav";
import { poDict, poLabels } from "@/lib/protection/i18n";
import { listCases } from "@/lib/protection/store";
import { CANDIDATES, MS_LEVELS, WINDOWS } from "@/lib/protection/core";

async function Overview({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = poDict(lang);
  const rows = await listCases();
  return (
    <>
      <h1>{d.nav.overview}</h1>
      <PoNav lang={lang} d={d} active="overview" />
      <p>{d.intro}</p>
      <section className="card">
        <h2>{d.limits}</h2>
        <ul>{d.limit_.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>

      <h2>{d.cases}</h2>
      {rows.length === 0 ? <p className="muted">{d.none}</p> : (
        <table className="small">
          <thead><tr><th>{d.code}</th><th>{d.operation}</th><th>{d.endpoint}</th><th>{d.evidenceCount}</th><th>{d.activeRestrictions}</th><th>{d.dataKind}</th><th></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td><Link href={`/${lang}/rcs/protection/${r.id}`}>{r.code}</Link></td><td>{r.operation}</td><td>{r.endpoint}</td>
              <td>{r.evidence}</td><td>{r.active_restrictions}</td><td>{label(d.dk_, r.data_kind)}</td><td className="muted">{when(r.created_at, lang)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <ActionForm endpoint="/api/v1/protection/cases" labels={poLabels(labels(t), d, d.newCase)} title={d.newCase} fields={[
        { name: "code", label: d.code, type: "text", required: true, placeholder: "PO-1" },
        { name: "operation", label: d.operation, type: "textarea", required: true }, { name: "endpoint", label: d.endpoint, type: "textarea", required: true },
        { name: "boundary", label: d.boundary, type: "text", required: true }, { name: "horizon", label: d.horizon, type: "text", required: true },
        { name: "ruleVersion", label: d.ruleVersion, type: "text", required: true }, { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dk_) },
      ]} />

      <h2>{d.vocabTitle}</h2>
      <section className="card">
        <h3>{d.msTitle}</h3>
        <table className="small"><tbody>{MS_LEVELS.map((m) => <tr key={m}><th>{m}</th><td>{d.ms_[m]}</td><td className="muted">{d.msLimit_[m]}</td></tr>)}</tbody></table>
        <p className="small muted">{d.msNote}</p>
      </section>
      <section className="card">
        <h3>{d.winTitle}</h3>
        <table className="small"><tbody>{WINDOWS.map((w) => <tr key={w}><th>{d.win_[w]}</th><td className="muted">{d.winNot_[w]}</td></tr>)}</tbody></table>
        <p className="small muted">{d.winNote}</p>
      </section>
      <section className="card">
        <h3>{d.candTitle}</h3>
        <table className="small"><tbody>{CANDIDATES.map((c) => <tr key={c}><th>{c}</th><td>{d.cand_[c]}</td><td className="muted">{d.candMeaning_[c]}</td></tr>)}</tbody></table>
        <p className="small muted">{d.candNote}</p>
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Overview params={params} /></Suspense>;
}
