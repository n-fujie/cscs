import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { labels, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { ixDict, ixLabels } from "@/lib/integration/i18n";
import { listRuns } from "@/lib/integration/store";
import { DEFAULT_PARAMS, FAILURES, FAILURE_THRESHOLDS, MECHANISMS, MECHANISM_SOURCE, OUTCOMES, seedList, simulate, type Summary } from "@/lib/integration/sim";
import type { Stat } from "@/lib/rcs/simulator";

type P = PageProps<"/[lang]/rcs/integration">;
const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(3));
const delta = (s: Stat) => (s.mean === null ? "" : `Δ ${s.mean > 0 ? "+" : ""}${num(s.mean)}`);
const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);

async function Integration({ params, searchParams }: { params: P["params"]; searchParams: P["searchParams"] }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = ixDict(lang);
  const sp = await searchParams;
  const seeds = [4, 8, 16].includes(Number(sp.seeds)) ? Number(sp.seeds) : 8;
  const r = simulate(DEFAULT_PARAMS, seedList(seeds));
  const runs = await listRuns();
  const full = r.main.find((m) => m.condition === "cscs")!;
  const base = `/${lang}/rcs/integration`;
  const changes = (a: Summary) => {
    const out: string[] = [];
    for (const f of FAILURES) if ((a.flagRate[f] ?? 0) !== (full.flagRate[f] ?? 0)) out.push(`${d.fail_[f].split(":")[0]} ${pct(full.flagRate[f])} → ${pct(a.flagRate[f])}`);
    for (const o of OUTCOMES) {
      const x = a.outcomes[o].mean, y = full.outcomes[o].mean;
      if (x !== null && y !== null && Math.abs(x - y) > Math.max(0.01, Math.abs(y) * 0.02)) out.push(`${d.out_[o]} ${num(y)} → ${num(x)}`);
    }
    return out;
  };
  return (
    <>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      <section className="card">
        <h2>{d.limits}</h2>
        <ul>{d.limit_.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="small muted">{r.model} · {d.seeds}: {[4, 8, 16].map((n) => <Link key={n} className="chip" aria-current={n === seeds ? "page" : undefined} href={`${base}?seeds=${n}`}>{n}</Link>)}</p>
      </section>

      <section className="card">
        <h2>{d.mechanisms}</h2>
        <table className="small"><thead><tr><th></th><th>{d.source}</th></tr></thead>
          <tbody>{MECHANISMS.map((m) => <tr key={m}><td>{d.mech_[m]}</td><td className="muted">{MECHANISM_SOURCE[m]}</td></tr>)}</tbody></table>
      </section>

      <section className="card">
        <h2>{d.outcomesTitle}</h2>
        <p className="small muted">{d.outcomesNote}</p>
        <table className="small">
          <thead><tr><th></th>{r.main.map((m) => <th key={m.condition}>{d.cond_[m.condition]}</th>)}</tr></thead>
          <tbody>{OUTCOMES.map((o) => (
            <tr key={o}><th>{d.out_[o]}</th>{r.main.map((m) => { const st = m.outcomes[o]; return (
              <td key={m.condition}><strong>{num(st.mean)}</strong>{st.ci95 ? <span className="muted"> [{num(st.ci95[0])}, {num(st.ci95[1])}]</span> : null}
                {m.condition !== "control" ? <><br /><span className="muted">{delta(m.vsControl.outcomes[o])}</span></> : null}</td>); })}</tr>
          ))}</tbody>
        </table>
      </section>

      <section className="card">
        <h2>{d.failuresTitle}</h2>
        <p className="small muted">{d.failuresNote}</p>
        <table className="small">
          <thead><tr><th></th><th>{d.threshold}</th>{r.main.map((m) => <th key={m.condition}>{d.cond_[m.condition]}</th>)}</tr></thead>
          <tbody>{FAILURES.map((f) => (
            <tr key={f}><th>{d.fail_[f]}</th><td>{FAILURE_THRESHOLDS[f]}</td>{r.main.map((m) => <td key={m.condition}>{num(m.failures[f].mean)} ({pct(m.flagRate[f])})</td>)}</tr>
          ))}</tbody>
        </table>
      </section>

      <section className="card">
        <h2>{d.ablationTitle}</h2>
        <p className="small muted">{d.ablationNote}</p>
        <table className="small">
          <thead><tr><th>{d.without}</th><th>{d.changed}</th></tr></thead>
          <tbody>{r.ablation.map((a, i) => { const c = changes(a); return (
            <tr key={a.condition}><td>{d.mech_[MECHANISMS[i]].split(":")[0]}</td><td>{c.length ? <ul className="small">{c.map((x) => <li key={x}>{x}</li>)}</ul> : <span className="muted">{d.none}</span>}</td></tr>
          ); })}</tbody>
        </table>
      </section>

      <section className="card">
        <h2>{d.sensTitle}</h2>
        <p className="small muted">{d.sensNote}</p>
        <table className="small">
          <thead><tr><th></th><th></th>{FAILURES.map((f) => <th key={f}>{d.fail_[f].split(":")[0]}</th>)}</tr></thead>
          <tbody>{r.sensitivity!.flatMap((s) => s.levels.map((l, i) => (
            <tr key={`${s.param}${l.value}`}><th>{i === 0 ? d.param_[s.param] : ""}</th><td>{l.value}</td>
              {FAILURES.map((f) => <td key={f}>{pct(l.control.flagRate[f])} / {pct(l.cscs.flagRate[f])}</td>)}</tr>
          )))}</tbody>
        </table>
        <p className="small muted">{d.control} / {d.cscs}</p>
      </section>

      <section className="card">
        <h2>{d.runsTitle}</h2>
        <p className="small muted">{d.runsNote}</p>
        {runs.length === 0 ? <p className="small muted">{d.noRuns}</p> : (
          <table className="small"><thead><tr><th>{d.label}</th><th>{d.seeds}</th><th>{d.hash}</th><th>{d.created}</th></tr></thead>
            <tbody>{runs.map((x) => <tr key={x.id}><td><Link href={`${base}/${x.id}`}>{x.label}</Link></td><td>{x.seeds.length}</td><td className="mono">{x.result_hash.slice(0, 16)}…</td><td className="muted">{when(x.created_at, lang)}</td></tr>)}</tbody></table>
        )}
        <ActionForm endpoint="/api/v1/integration/runs" labels={ixLabels(labels(t), d, d.store)} title={d.store} fields={[
          { name: "label", label: d.label, type: "text", required: true },
          { name: "seeds", label: d.seeds, type: "number", defaultValue: "8" },
        ]} />
      </section>
    </>
  );
}

export default function Page({ params, searchParams }: P) {
  return <Suspense fallback={<p className="muted">…</p>}><Integration params={params} searchParams={searchParams} /></Suspense>;
}
