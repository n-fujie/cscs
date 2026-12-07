import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { q } from "@/lib/db";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { p2Dict, type P2Dict } from "@/lib/rcs/i18n-p2";
import { METRICS, type ConditionResult, type MetricKey, type simulate } from "@/lib/rcs/simulator";
import { ActionForm } from "@/components/rcs/action-form";

type Out = ReturnType<typeof simulate>;
type Finding = Out["findings"][number];
const KEYS = Object.keys(METRICS) as MetricKey[];
const f3 = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toFixed(3));

function Table({ results, s }: { results: ConditionResult[]; s: P2Dict["sim"] }) {
  return (
    <div className="table-wrap"><table className="table small sim">
      <thead><tr><th>{s.condition}</th>{KEYS.map((k) => <th key={k} className="num" title={METRICS[k].label}>{label(s.metric_, k)}</th>)}</tr></thead>
      <tbody>{results.map((r) => (
        <tr key={r.condition}><td>{label(s.cond_, r.condition)}</td>
          {KEYS.map((k) => {
            const m = r.metrics[k], dlt = r.vsControl[k];
            return <td key={k} className="num">{f3(m.mean)}{r.condition !== "individual_eligibility" && dlt.ci95 && <div className="muted">{dlt.mean! >= 0 ? "+" : ""}{f3(dlt.mean)} [{f3(dlt.ci95[0])}, {f3(dlt.ci95[1])}]</div>}</td>;
          })}
        </tr>
      ))}</tbody>
    </table></div>
  );
}

function Findings({ fs, s }: { fs: Finding[]; s: P2Dict["sim"] }) {
  if (!fs.length) return <p className="small muted">{s.noFindings}</p>;
  return <ul className="small">{fs.map((f, i) => (
    <li key={i}><span className={f.direction === "better_than_control" ? "state solid" : "state warn"}>{f.direction === "better_than_control" ? s.better : s.worse}</span> {label(s.cond_, f.condition)} · {label(s.metric_, f.metric)} ({f.diff >= 0 ? "+" : ""}{f3(f.diff)})</li>
  ))}</ul>;
}

async function Simulator({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const s = p2Dict(lang).sim;
  const runs = await q<{ id: string; model_version: string; config: Record<string, unknown>; seeds: number[]; results: Out; created_at: Date; created_by: string | null }>(
    `select r.id, r.model_version, r.config, r.seeds, r.results, r.created_at, p.handle created_by from rcs_simulation_runs r left join rcs_profiles p on p.id = r.created_by order by r.created_at desc limit 10`);
  const last = runs[0];
  return (
    <>
      <h1>{s.title}</h1>
      <p className="notice small">{s.intro}</p>
      <ActionForm endpoint="/api/v1/rcs/simulations" labels={labels(t, s.run)} title={s.run} resetOnSuccess={false} fields={[
        { name: "seeds", label: s.seeds, type: "number", min: 2, max: 50, defaultValue: "12" },
        { name: "researchers", label: s.researchers, type: "number", min: 50, max: 2000, defaultValue: "400" },
        { name: "periods", label: s.periods, type: "number", min: 6, max: 60, defaultValue: "24" },
        { name: "sweep", label: s.sweep, type: "select", options: opts(s.sweep_) },
      ]} />
      {!last ? <p className="muted">{s.none}</p> : (
        <>
          <h2>{s.latest}</h2>
          <p className="small muted">{s.model}: {last.model_version} · {when(last.created_at, lang)} · @{last.created_by ?? "—"} · {s.seeds}: {last.seeds.length} · {s.researchers}: {String(last.config.researchers)} · {s.periods}: {String(last.config.periods)} · {s.sweep}: {label(s.sweep_, String(last.config.sweep ?? "none"))}</p>
          <p className="notice small">{last.results.notice}</p>
          <Table results={last.results.results} s={s} />
          <h3>{s.findings}</h3>
          <Findings fs={last.results.findings} s={s} />
          <h3>{s.noBenefit}</h3>
          <p className="small muted">{last.results.noBenefitCheck.description}</p>
          <Findings fs={last.results.noBenefitCheck.findings} s={s} />
          <details className="rcs-more"><summary>{s.noBenefit}</summary><Table results={last.results.noBenefitCheck.results} s={s} /></details>
          {last.results.sweeps.map((w) => (
            <details key={`${w.param}${w.value}`} className="rcs-more"><summary>{s.sweepTitle}: {w.param} = {w.value.toFixed(2)}</summary>
              <Findings fs={w.findings} s={s} /><Table results={w.results} s={s} /></details>
          ))}
          <details className="rcs-more"><summary>{s.config}</summary><pre className="mono small">{JSON.stringify(last.config, null, 1)}</pre></details>
          {runs.length > 1 && (<><h2>{s.runs}</h2><ul className="small">{runs.slice(1).map((r) => <li key={r.id}>{when(r.created_at, lang)} · {r.model_version} · {label(s.sweep_, String(r.config.sweep ?? "none"))} · {r.seeds.length} {s.seeds}</li>)}</ul></>)}
        </>
      )}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/simulator">) {
  return <Suspense fallback={<p className="muted">…</p>}><Simulator params={params} /></Suspense>;
}
