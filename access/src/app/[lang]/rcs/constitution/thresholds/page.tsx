import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { CxNav } from "@/components/constitution/cx-nav";
import { cxDict, cxText } from "@/lib/constitution/i18n";
import { interpretRdtCdt, REGISTER_MEANING, THRESHOLD_REGISTERS } from "@/lib/constitution/core";
import { listStudies } from "@/lib/constitution/store";

async function Thresholds({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = cxDict(lang);
  const studies = await listStudies();
  // §4: pairs only within one declared relation (same boundary; CDT local).
  const pairs = studies.filter((a) => a.kind === "RDT").flatMap((a) => studies
    .filter((b) => b.kind === "CDT" && b.scope === "local" && b.boundary.trim() === a.boundary.trim())
    .map((b) => ({ a, b, rdt: a.verdict.feasibility === "established", cdt: b.verdict.feasibility === "established" })));
  return (
    <>
      <h1>{d.nav.thresholds}</h1>
      <CxNav lang={lang} d={d} active="thresholds" />
      <p>{d.thIntro}</p>
      {studies.length === 0 && <p className="muted">{d.none}</p>}
      {studies.map((s) => {
        const spec = THRESHOLD_REGISTERS[s.kind];
        const regs = [...spec.feasibility, ...(spec.wider ?? []), ...spec.observedApart];
        return (
          <section key={s.id} className="card">
            <h2>{s.kind} · {s.title}</h2>
            <p className="small">{d.boundary}: {s.boundary} · {d.subject}: {s.subject} · {d.horizon}: {s.horizon} · {label(d.tscope_, s.scope)} · {label(d.dkind_, s.data_kind)}{s.industry && <> · {s.industry}</>}</p>
            <p><strong>{d.feasibility}</strong>: <span className="state">{label(d.feas_, s.verdict.feasibility)}</span>
              {s.verdict.economicThreshold && <> · <strong>{d.economic}</strong>: {label(d.feas_, s.verdict.economicThreshold)}</>}</p>
            <ul className="small">{Object.entries(s.verdict.registers).map(([r, v]) => <li key={r}><strong>{r}</strong> {cxText(lang, REGISTER_MEANING[s.kind][r])}: {label(d.disp_, v.disposition)} ({v.findings})</li>)}</ul>
            <p className="small"><strong>{d.observedApart}</strong>: {Object.entries(s.verdict.observed).map(([r, v]) => `${r} ${label(d.disp_, v.disposition)}`).join(" · ")}</p>
            <ul className="small muted">{s.verdict.notes.map((n) => <li key={n}>{cxText(lang, n)}</li>)}</ul>
            <ActionForm compact endpoint={`/api/v1/constitution/thresholds/${s.id}/findings`} labels={labels(t, d.addFinding)} title={d.addFinding} fields={[
              { name: "register", label: d.tregister, type: "select", options: regs.map((r) => [r, `${r} — ${cxText(lang, REGISTER_MEANING[s.kind][r])}`] as [string, string]) },
              { name: "disposition", label: d.disposition, type: "select", options: opts(d.disp_) },
              { name: "experiment", label: d.experiment, type: "text", required: true },
              { name: "evidence", label: d.evidence, type: "textarea" }, { name: "reason", label: d.reason, type: "textarea" },
            ]} />
          </section>
        );
      })}
      <section className="card">
        <h2>{d.pairTitle}</h2>
        <p className="small muted">{d.pairIntro}</p>
        {pairs.length === 0 ? <p className="muted">{d.pairNone}</p> : <ul className="small">{pairs.map(({ a, b, rdt, cdt }) => (
          <li key={`${a.id}-${b.id}`}><strong>{a.title}</strong> × <strong>{b.title}</strong>: RDT {label(d.feas_, a.verdict.feasibility)} · CDT {label(d.feas_, b.verdict.feasibility)} — {cxText(lang, interpretRdtCdt(rdt, cdt))}</li>
        ))}</ul>}
      </section>
      <ActionForm endpoint="/api/v1/constitution/thresholds" labels={labels(t, d.newStudy)} title={d.newStudy} fields={[
        { name: "kind", label: d.tkind, type: "select", options: [["RDT", "RDT"], ["WDT", "WDT"], ["CDT", "CDT"]] },
        { name: "title", label: d.title, type: "text", required: true }, { name: "boundary", label: d.boundary, type: "textarea", required: true },
        { name: "subject", label: d.subject, type: "text", required: true }, { name: "taskPanel", label: d.taskPanel, type: "textarea" },
        { name: "horizon", label: d.horizon, type: "text", required: true }, { name: "disruptions", label: d.disruptions, type: "textarea" },
        { name: "alternatives", label: d.alternatives, type: "textarea" }, { name: "scope", label: d.tscope, type: "select", options: opts(d.tscope_) },
        { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dkind_) }, { name: "industry", label: d.industry, type: "text" },
      ]} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Thresholds params={params} /></Suspense>;
}
