import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { AtNav } from "@/components/atlas/at-nav";
import { fill, qaDict } from "@/lib/atlas/i18n";
import * as K from "@/lib/atlas/core";

const f3 = (n: number) => n.toFixed(3);
/** Six decimals, ties to even (the book prints the exact tie 0.9453125 as 0.945312). */
const f6 = (n: number) => {
  const x = n * 1e6, fl = Math.floor(x);
  const r = Math.abs(x - fl - 0.5) < 1e-6 ? (fl % 2 === 0 ? fl : fl + 1) : Math.round(x);
  return (r / 1e6).toFixed(6);
};
const f4 = (n: number) => n.toFixed(4);
const ok = (b: boolean, d: { yes: string; no: string }) => (b ? d.yes : d.no);

async function Lab({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await rcsLang(params);
  await memberPage(lang);
  const d = qaDict(lang);
  const q = K.experimentQ(), p = K.experimentP(), tt = K.experimentT(), e = K.experimentE(), b = K.experimentB(), s = K.experimentS(), rd = K.remoteDelay(), w = K.rdtWitness();
  const pCols = ["ever", "end", "activeLoss", "suspension", "endL", "output"] as const;
  const t6Cols = ["pairs", "retained", "newly", "lost", "bothNeg"] as const;
  const tCols = ["all", "initial", "endA", "endL", "throughout", "laterLoss", "initialEndL"] as const;
  const eCols = ["endCommon", "privateToCommon", "lapse"] as const;
  const bothFrom = e.example.both.routes.indexOf("common");
  return (
    <>
      <h1>{d.nav.lab}</h1>
      <AtNav lang={lang} d={d} active="lab" />
      <p>{d.labIntro}</p>

      <section className="card">
        <h2>{d.qTitle}</h2>
        <p className="notice small" role="note"><strong>{d.qBadge}</strong> · execution: {q.execution}</p>
        <table className="small">
          <thead><tr><th>{d.qubits}</th><th>{d.iterations}</th>{K.LAMBDAS.map((l) => <th key={l}>λ = {l}</th>)}</tr></thead>
          <tbody>{K.QUBITS.flatMap((n) => [
            <tr key={`${n}r`}><th>{n}</th><td>{q.iterations[n]}</td>{q.means[n].map((v, i) => <td key={i}>{f6(v)}</td>)}<td className="muted">{d.reproduced}</td></tr>,
            <tr key={`${n}b`}><th></th><td></td>{K.TABLE3[n].map((v, i) => <td key={i} className="muted">{f6(v)}</td>)}<td className="muted">{d.book}</td></tr>,
          ])}</tbody>
        </table>
        <p className="small muted">{fill(d.qNote, { n: q.evaluations, ok: ok(q.allChecks, d), c: `${q.classical}/8`, s: `${q.spiking}/8` })}</p>
      </section>

      <section className="card">
        <h2>{d.pTitle}</h2>
        <table className="small">
          <thead><tr><th></th>{pCols.map((c) => <th key={c}>{d.pCols[c]}</th>)}</tr></thead>
          <tbody>{K.REGIMES.flatMap((r) => [
            <tr key={`${r}r`}><th>{d.regime_[r]}</th>{pCols.map((c) => <td key={c}>{c === "output" ? f3(p.byRegime[r][c]) : p.byRegime[r][c]}</td>)}<td className="muted">{d.reproduced}</td></tr>,
            <tr key={`${r}b`}><th></th>{pCols.map((c) => <td key={c} className="muted">{c === "output" ? f3(K.TABLE5_BOOK[r][c]) : K.TABLE5_BOOK[r][c]}</td>)}<td className="muted">{d.book}</td></tr>,
          ])}</tbody>
        </table>
        <p className="small muted">{fill(d.pNote, { t: p.trajectories, c: p.cycles, ok: ok(p.conserved, d) })}</p>
        <p className="small">{fill(d.sigNote, { a: p.signatureCycles, b: p.signatureAdequate })}</p>
        <h3>{d.t6Title}</h3>
        <table className="small">
          <thead><tr><th></th>{t6Cols.map((c) => <th key={c}>{d.t6Cols[c]}</th>)}</tr></thead>
          <tbody>{(["noise", "cost"] as const).flatMap((k) => [
            <tr key={`${k}r`}><th>{d.t6_[k]}</th>{t6Cols.map((c) => <td key={c}>{p[k][c]}</td>)}<td className="muted">{d.reproduced}</td></tr>,
            <tr key={`${k}b`}><th></th>{t6Cols.map((c) => <td key={c} className="muted">{K.TABLE6_BOOK[k][c]}</td>)}<td className="muted">{d.book}</td></tr>,
          ])}</tbody>
        </table>
        <h3>{d.parityTitle}</h3>
        <ul className="small">
          <li>{fill(d.parity_.manager, { a: p.parity.managerSame, b: p.parity.managerPairs })}</li>
          <li>{fill(d.parity_.spike, { a: p.parity.spikeSame, b: p.parity.spikePairs })}</li>
          <li>{fill(d.parity_.admin, { a: p.parity.adminOutputEqual, b: p.parity.adminCycles, c: p.parity.adminProbeDiffer })}</li>
          <li>{fill(d.parity_.noRole, { a: p.noRoleCapital.endA, b: p.noRoleCapital.n })}</li>
        </ul>
      </section>

      <section className="card">
        <h2>{d.tTitle}</h2>
        <table className="small">
          <thead><tr><th></th>{tCols.map((c) => <th key={c}>{d.tCols[c]}</th>)}</tr></thead>
          <tbody>{(["carry", "release"] as const).flatMap((k) => [
            <tr key={`${k}r`}><th>{d[k]}</th>{tCols.map((c) => <td key={c}>{tt[k][c]}</td>)}<td className="muted">{d.reproduced}</td></tr>,
            <tr key={`${k}b`}><th></th>{tCols.map((c) => <td key={c} className="muted">{K.TABLE7_BOOK[k][c]}</td>)}<td className="muted">{d.book}</td></tr>,
          ])}</tbody>
        </table>
        <p className="small muted">{d.tNote}</p>
      </section>

      <section className="card">
        <h2>{d.eTitle}</h2>
        <table className="small">
          <thead><tr><th></th>{eCols.map((c) => <th key={c}>{d.eCols[c]}</th>)}<th>{d.eCols.blockedEndCommon}</th></tr></thead>
          <tbody>{K.E_SCHEDULES.flatMap((k) => [
            <tr key={`${k}r`}><th>{d.eSched_[k]}</th>{eCols.map((c) => <td key={c}>{e.rows[k][c]}</td>)}<td>{e.rows[k].blockedEndCommon}</td><td className="muted">{d.reproduced}</td></tr>,
            <tr key={`${k}b`}><th></th>{eCols.map((c) => <td key={c} className="muted">{K.TABLE8_BOOK[k][c]}</td>)}<td className="muted">0</td><td className="muted">{d.book}</td></tr>,
          ])}</tbody>
        </table>
        <p className="small muted">{fill(d.eNote, { a: f4(e.example.stable.outputs[11]), b: bothFrom })}</p>
      </section>

      <section className="card">
        <h2>{d.bTitle}</h2>
        <ul className="small">
          <li>{fill(d.bLines.copies, { a: b.replayAll, b: b.copiesWithoutConsent, c: b.sharedCopyWithoutConsent })}</li>
          <li>{fill(d.bLines.time, { n: b.fastPrivate, m: b.fastShared, a: b.discretionaryPrivateFast, b: b.discretionarySharedFast, c: ok(b.timeConserved, d) })}</li>
          <li>{fill(d.bLines.upkeep, { a: b.transferredUpstream, b: ok(b.upkeepConserved, d) })}</li>
          <li>{fill(d.bLines.amend, { a: b.amendment, b: b.stop, c: b.amendNoStop, d: b.stopNoAmend })}</li>
        </ul>
      </section>

      <section className="card">
        <h2>{d.sTitle}</h2>
        <table className="small">
          <thead><tr><th></th><th>{d.notAuthorised}</th><th>{d.authorised}</th></tr></thead>
          <tbody>{K.MS_LEVELS.map((m) => {
            const r = s.records.filter((x) => x.ms === m);
            return <tr key={m}><th>{m}</th>{r.map((x) => <td key={String(x.authorised)}>{x.retained ? d.retained : d.lost}{x.sharedRoot ? ` (${d.reading_.shared_root})` : ""}</td>)}</tr>;
          })}</tbody>
        </table>
        <p className="small muted">{fill(d.sNote, { a: s.withoutAuthorisation, b: s.withAuthorisation })}</p>
      </section>

      <section className="card">
        <h2>{d.rTitle}</h2>
        <table className="small"><tbody>{rd.map((r) => (
          <tr key={`${r.au}${r.mode}`}><th>{r.au} AU</th><td>{d.mode_[r.mode]}</td><td>{r.seconds.toFixed(r.mode === "remote" ? 1 : 0)} s</td><td>{r.meetsDeadline ? d.meets : d.misses}</td></tr>
        ))}</tbody></table>
        <p className="small muted">{d.rNote}</p>
      </section>

      <section className="card">
        <h2>{d.rdtTitle}</h2>
        <p className="small">{fill(d.rdtNote, { a: w.pairs, b: w.techUnchanged, c: w.bothOperateSame, d: w.noRoleEndA })}</p>
        <p className="small muted">{d.book}: {K.RDT_BOOK.pairs} / {K.RDT_BOOK.techUnchanged} / {K.RDT_BOOK.bothOperateSame} / {K.RDT_BOOK.noRoleEndA}</p>
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Lab params={params} /></Suspense>;
}
