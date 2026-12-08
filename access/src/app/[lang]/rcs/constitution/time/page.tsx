import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { CxNav } from "@/components/constitution/cx-nav";
import { cxDict, cxText } from "@/lib/constitution/i18n";
import { timeView } from "@/lib/constitution/store";

async function Time({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const d = cxDict(lang);
  const accounts = await timeView(me.id);
  return (
    <>
      <h1>{d.nav.time}</h1>
      <CxNav lang={lang} d={d} active="time" />
      <p>{d.timeIntro}</p>
      {accounts.length === 0 && <p className="muted">{d.none}</p>}
      {accounts.map((a) => (
        <section key={a.account} className="card">
          <h2>{a.account}</h2>
          <p><strong>{d.dividend}</strong>: {a.result.dividend} h</p>
          <ul className="small">
            <li>{d.ownReduction}: {a.result.ownNecessaryReduction} h</li><li>{d.humanReduction}: {a.result.humanNecessaryReduction} h</li>
            <li>{d.shifted}: {a.result.shiftedToUnpaid} / {a.result.shiftedToSuppliers} h</li><li>{d.recaptured}: {a.result.recaptured} h</li>
          </ul>
          <ul className="small muted">{a.result.notes.map((n) => <li key={n}>{cxText(lang, n)}</li>)}</ul>
          <ul className="small">{a.entries.map((e) => <li key={e.id}>{label(d.phase_, e.phase)} · {label(d.cat_, e.category)} · {label(d.bearer_, e.bearer)} · {Number(e.hours)} h</li>)}</ul>
        </section>
      ))}
      <ActionForm endpoint="/api/v1/constitution/time" labels={labels(t, d.addTime)} title={d.addTime} fields={[
        { name: "account", label: d.account, type: "text", required: true }, { name: "phase", label: d.phase, type: "select", options: opts(d.phase_) },
        { name: "category", label: d.category, type: "select", options: opts(d.cat_) }, { name: "bearer", label: d.bearer, type: "select", options: opts(d.bearer_) },
        { name: "hours", label: d.hours, type: "number", min: 0, step: 0.5, required: true },
        { name: "supportAdequate", label: d.supportAdequate, type: "checkbox" }, { name: "outputRequired", label: d.outputRequired, type: "checkbox" },
        { name: "note", label: d.note, type: "text" },
      ]} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Time params={params} /></Suspense>;
}
