import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { q } from "@/lib/db";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { p2Dict, type P2Dict } from "@/lib/rcs/i18n-p2";
import { METRICS, type ConditionResult, type Effect, type MetricKey, type Stat, type simulate, type adverseSearch } from "@/lib/rcs/simulator";
import { ActionForm, type Field } from "@/components/rcs/action-form";

type Out = ReturnType<typeof simulate> & { adverse: ReturnType<typeof adverseSearch> | null };
type Finding = Out["findings"][number];
type S = P2Dict["sim"];
const KEYS = Object.keys(METRICS) as MetricKey[];
const FAMILIES = ["outcome", "failure_mode", "rules", "cost"] as const;
const f3 = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toFixed(3));
const sgn = (x: number | null) => (x !== null && x >= 0 ? "+" : "");
const Ci = ({ e }: { e: Effect | Stat }) => (e.ci95 ? <span className="muted"> [{f3(e.ci95[0])}, {f3(e.ci95[1])}]</span> : null);
const clear = (e: Effect) => !!e.ci95 && (e.ci95[0] > 0 || e.ci95[1] < 0);

/** One table per metric family, so outcomes and CSCS's own failure modes are read separately and never summed. */
function Table({ results, s }: { results: ConditionResult[]; s: S }) {
  return (
    <>{FAMILIES.map((fam) => {
      const keys = KEYS.filter((k) => METRICS[k].family === fam && results.some((r) => r.metrics[k].mean !== null));
      if (!keys.length) return null;
      return (
        <div key={fam}>
          <h4>{s.families[fam]}</h4>
          <div className="table-wrap"><table className="table small sim">
            <thead><tr><th>{s.condition}</th>{keys.map((k) => <th key={k} className="num" title={METRICS[k].label}>{label(s.metric_, k)}</th>)}</tr></thead>
            <tbody>{results.map((r) => (
              <tr key={r.condition}><td>{label(s.cond_, r.condition)}</td>
                {keys.map((k) => {
                  const m = r.metrics[k], d = r.vsControl[k];
                  return <td key={k} className="num">{f3(m.mean)}{r.condition !== "individual_eligibility" && d.ci95 && <div className={clear(d) ? "" : "muted"}>{sgn(d.mean)}{f3(d.mean)}<Ci e={d} /></div>}</td>;
                })}
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      );
    })}</>
  );
}

function Findings({ fs, s }: { fs: Finding[]; s: S }) {
  if (!fs.length) return <p className="small muted">{s.noFindings}</p>;
  return <ul className="small">{fs.map((f, i) => (
    <li key={i}><span className={f.direction === "better_than_control" ? "state solid" : "state warn"}>{f.direction === "better_than_control" ? s.better : s.worse}</span> {label(s.cond_, f.condition)} · {label(s.metric_, f.metric)} ({sgn(f.diff)}{f3(f.diff)})</li>
  ))}</ul>;
}

function EffectTable({ rows, metrics, s, head }: { rows: { name: string; effects: Record<string, Effect> }[]; metrics: MetricKey[]; s: S; head: string }) {
  return (
    <div className="table-wrap"><table className="table small sim">
      <thead><tr><th>{head}</th>{metrics.map((k) => <th key={k} className="num" title={METRICS[k].label}>{label(s.metric_, k)}</th>)}</tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.name}><td>{r.name}</td>{metrics.map((k) => {
          const e = r.effects[k];
          return <td key={k} className="num">{e ? <><span className={clear(e) ? "" : "muted"}>{sgn(e.mean)}{f3(e.mean)}</span><Ci e={e} />{e.dz !== null && clear(e) && <div className="muted">{s.dz} {f3(e.dz)}</div>}</> : "—"}</td>;
        })}</tr>
      ))}</tbody>
    </table></div>
  );
}

function StatTable({ rows, metrics, s, head }: { rows: { name: string; metrics: Record<string, Stat> }[]; metrics: MetricKey[]; s: S; head: string }) {
  return (
    <div className="table-wrap"><table className="table small sim">
      <thead><tr><th>{head}</th>{metrics.map((k) => <th key={k} className="num" title={METRICS[k].label}>{label(s.metric_, k)}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td>{metrics.map((k) => <td key={k} className="num">{f3(r.metrics[k]?.mean)}{r.metrics[k]?.ci95 && <div><Ci e={r.metrics[k]} /></div>}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

function Analyses({ out, s }: { out: Out; s: S }) {
  return (
    <>
      {out.placebo && (
        <details className="rcs-more" open><summary>{s.placebo}</summary>
          <p className="small muted">{s.placeboText}</p>
          <div className="table-wrap"><table className="table small">
            <thead><tr><th>{s.design}</th><th>{s.inert}</th><th>{s.residual}</th><th>{s.capacity}</th></tr></thead>
            <tbody>{out.placebo.map((p) => (
              <tr key={p.mechanism}><td>{label(s.mech_, p.mechanism)}</td><td>{p.inertIdentical ? "✓" : "✗"}</td>
                <td>{p.residualBenefit.length ? p.residualBenefit.map((k) => label(s.metric_, k)).join(", ") : s.noneLeft}</td>
                <td>{p.capacityMatched ? (p.capacityMatched.residualBenefit.length ? p.capacityMatched.residualBenefit.map((k) => label(s.metric_, k)).join(", ") : s.noneLeft) : "—"}</td></tr>
            ))}</tbody>
          </table></div>
        </details>
      )}
      {out.ablation && (() => {
        const ms = Object.keys(out.ablation[0]?.contributionInFull ?? {}) as MetricKey[];
        return (
          <details className="rcs-more"><summary>{s.ablation}</summary>
            <h4>{s.contribution}</h4>
            <EffectTable s={s} head={s.design} metrics={ms} rows={out.ablation.map((a) => ({ name: label(s.mech_, a.mechanism), effects: a.contributionInFull }))} />
            <h4>{s.alone}</h4>
            <EffectTable s={s} head={s.design} metrics={ms} rows={out.ablation.map((a) => ({ name: label(s.mech_, a.mechanism), effects: a.effectAlone }))} />
          </details>
        );
      })()}
      {out.factorial && (
        <details className="rcs-more"><summary>{s.mainEffects} · 2^{out.factorial.factors.length} = {out.factorial.cells}</summary>
          <EffectTable s={s} head={s.design} metrics={out.factorial.metrics} rows={out.factorial.factors.map((f) => ({ name: label(s.mech_, f), effects: out.factorial!.mainEffects[f] }))} />
          <h4>{s.interactions}</h4>
          {out.factorial.notableInteractions.length ? <ul className="small">{out.factorial.notableInteractions.map((i, n) => (
            <li key={n}>{label(s.mech_, i.a)} × {label(s.mech_, i.b)} · {label(s.metric_, i.metric)}: {sgn(i.effect.mean)}{f3(i.effect.mean)}<Ci e={i.effect} /></li>
          ))}</ul> : <p className="small muted">{s.noFindings}</p>}
        </details>
      )}
      {out.ruleMethods && (() => {
        const ms = Object.keys(out.ruleMethods[0]?.metrics ?? {}) as MetricKey[];
        return <details className="rcs-more"><summary>{s.ruleMethods}</summary><StatTable s={s} head={s.method} metrics={ms} rows={out.ruleMethods.map((r) => ({ name: label(s.ruleMethod_, r.method), metrics: r.metrics }))} /></details>;
      })()}
      {out.allocation && (() => {
        const ms = Object.keys(out.allocation[0]?.metrics ?? {}) as MetricKey[];
        return <details className="rcs-more"><summary>{s.allocation}</summary><EffectTable s={s} head={s.design} metrics={ms} rows={out.allocation.map((r) => ({ name: label(s.design_, r.design), effects: r.vsControl }))} /></details>;
      })()}
      {out.adverse && (
        <details className="rcs-more" open><summary>{s.adverse}</summary>
          <p className="small">{out.adverse.cellsWhereCscsIsWorseOnSomeMetric} / {out.adverse.total} {s.adverseCount}.</p>
          <ul className="small">{Object.entries(out.adverse.worseByMetric).map(([k, n]) => <li key={k}>{label(s.metric_, k)}: {n}</li>)}</ul>
          <details className="rcs-more"><summary>{s.adverseText}</summary>
            <ul className="small mono">{out.adverse.cells.filter((c) => c.worse.length).map((c, i) => <li key={i}>{JSON.stringify(c.env)} → {c.worse.map((w) => `${w.metric} ${sgn(w.diff)}${f3(w.diff)}`).join("; ")}</li>)}</ul>
          </details>
        </details>
      )}
    </>
  );
}

async function Simulator({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const s = p2Dict(lang).sim;
  const runs = await q<{ id: string; model_version: string; config: Record<string, unknown>; seeds: number[]; results: Out; created_at: Date; created_by: string | null }>(
    `select r.id, r.model_version, r.config, r.seeds, r.results, r.created_at, p.handle created_by from rcs_simulation_runs r left join rcs_profiles p on p.id = r.created_by order by r.created_at desc limit 10`);
  const last = runs[0];
  const num = (name: string, min: number, max: number, step: number): Field => ({ name, label: label(s.envField_, name), type: "number", min, max, step, placeholder: s.envHint });
  return (
    <>
      <h1>{s.title}</h1>
      <p className="notice small">{s.intro}</p>
      <ActionForm endpoint="/api/v1/rcs/simulations" labels={labels(t, s.run)} title={s.run} resetOnSuccess={false} fields={[
        { name: "seeds", label: s.seeds, type: "number", min: 2, max: 50, defaultValue: "12" },
        { name: "researchers", label: s.researchers, type: "number", min: 50, max: 2000, defaultValue: "400" },
        { name: "periods", label: s.periods, type: "number", min: 6, max: 60, defaultValue: "24" },
        { name: "sweep", label: s.sweep, type: "select", options: opts(s.sweep_) },
        { name: "analyses", label: s.analyses, type: "multi", options: opts(s.analysis_), defaultValue: ["placebo", "ablation"] },
        { name: "factorial", label: s.factorial, type: "multi", options: opts(s.mech_), defaultValue: [] },
        { name: "allocation", label: label(s.envField_, "allocation"), type: "select", options: opts(s.allocation_) },
        { name: "ruleMethod", label: label(s.envField_, "ruleMethod"), type: "select", options: opts(s.ruleMethod_) },
        num("slotsShare", 0.05, 1, 0.05), num("collusion", 0, 0.9, 0.05), num("guarantorHoursPerPledge", 0, 40, 1), num("recognitionRate", 0, 1, 0.1),
        num("substitutability", 0, 1, 0.1), num("discardRate", 0, 1, 0.05), num("institutionalExclusion", 0, 0.5, 0.01), num("entryRate", 0, 0.2, 0.01),
      ]} />
      {!last ? <p className="muted">{s.none}</p> : (
        <>
          <h2>{s.latest}</h2>
          <p className="small muted">{s.model}: {last.model_version} · {when(last.created_at, lang)} · @{last.created_by ?? "—"} · {s.seeds}: {last.seeds.length} · {s.researchers}: {String(last.config.researchers)} · {s.periods}: {String(last.config.periods)} · {s.sweep}: {label(s.sweep_, String(last.config.sweep ?? "none"))}</p>
          <p className="small">{s.export}: <a href={`/api/v1/rcs/simulations/${last.id}/export?format=json`}>{s.exportJson}</a> · <a href={`/api/v1/rcs/simulations/${last.id}/export?format=csv`}>{s.exportCsv}</a> <span className="muted mono">{s.replay}</span></p>
          <p className="notice small">{last.results.notice}</p>
          {last.model_version.startsWith("rcs-sim-1") ? <p className="small muted">{last.model_version}</p> : null}
          <Table results={last.results.results} s={s} />
          <h3>{s.findings}</h3>
          <Findings fs={last.results.findings} s={s} />
          <h3>{s.noBenefit}</h3>
          <p className="small muted">{last.results.noBenefitCheck.description}</p>
          <Findings fs={last.results.noBenefitCheck.findings} s={s} />
          <Analyses out={last.results} s={s} />
          {last.results.sweeps.map((w) => (
            <details key={`${w.param}${w.value}`} className="rcs-more"><summary>{s.sweepTitle}: {w.param} = {typeof w.value === "number" ? w.value.toFixed(2) : label(s.ruleMethod_, String(w.value))}</summary>
              <Findings fs={w.findings} s={s} /><Table results={w.results} s={s} /></details>
          ))}
          <details className="rcs-more"><summary>{s.config}</summary><pre className="mono small">{JSON.stringify(last.config, null, 1)}</pre></details>
          {runs.length > 1 && (<><h2>{s.runs}</h2><ul className="small">{runs.slice(1).map((r) => <li key={r.id}>{when(r.created_at, lang)} · {r.model_version} · {label(s.sweep_, String(r.config.sweep ?? "none"))} · {r.seeds.length} {s.seeds} · <a href={`/api/v1/rcs/simulations/${r.id}/export?format=json`}>JSON</a></li>)}</ul></>)}
        </>
      )}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/simulator">) {
  return <Suspense fallback={<p className="muted">…</p>}><Simulator params={params} /></Suspense>;
}
