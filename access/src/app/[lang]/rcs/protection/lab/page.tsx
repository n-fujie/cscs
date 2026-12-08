import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { PoNav } from "@/components/protection/po-nav";
import { poDict } from "@/lib/protection/i18n";
import { CANDIDATES, ENDPOINTS, STUDY_A_EXPECTED, STUDY_B_BOOK, separationWitnesses, studyA, studyB } from "@/lib/protection/core";
import { LabQuerySchema } from "@/lib/protection/validation";

type P = PageProps<"/[lang]/rcs/protection/lab">;
const f2 = (n: number) => n.toFixed(2);
const yn = (b: boolean) => (b ? "1" : "0");

async function Lab({ params, searchParams }: { params: P["params"]; searchParams: P["searchParams"] }) {
  const { lang } = await rcsLang(params);
  await memberPage(lang);
  const d = poDict(lang);
  const sp = await searchParams;
  const parsed = LabQuerySchema.safeParse({ seeds: typeof sp.seeds === "string" ? sp.seeds : undefined });
  const seeds = parsed.success ? parsed.data.seeds : 4;
  const a = studyA();
  const w = separationWitnesses();
  const b = studyB(seeds);
  const base = `/${lang}/rcs/protection/lab`;
  const bKeys = ["legit", "invalid", "basic", "unreached", "reviewWork", "capacityStops", "deadlineLosses", "basicFreezes"] as const;
  const bookKeys = new Set(["legit", "invalid", "basic", "unreached", "reviewWork"]);
  return (
    <>
      <h1>{d.nav.lab}</h1>
      <PoNav lang={lang} d={d} active="lab" />
      <p>{d.labIntro}</p>

      <section className="card">
        <h2>{d.studyA}</h2>
        <table className="small">
          <thead><tr><th>{d.endpointCol}</th><th>{d.positives} ({d.reproduced} / {d.book})</th><th>{d.minimalSets} ({d.reproduced} / {d.book})</th><th></th></tr></thead>
          <tbody>{ENDPOINTS.map((e) => (
            <tr key={e}><td>{d.endpoint_[e]}</td><td>{a.positives[e]} / {STUDY_A_EXPECTED.positives[e]}</td><td>{a.minimalSets[e].length} / {STUDY_A_EXPECTED.minimalSets[e]}</td>
              <td className="mono">{a.minimalSets[e].map((s) => `{${s.join(",")}}`).join(" ")}</td></tr>
          ))}</tbody>
        </table>
        <p className="small">{d.overlap}: {a.overlap} / {STUDY_A_EXPECTED.overlap}</p>
        <h3>{d.subTitle}</h3>
        <table className="small">
          <thead><tr><th>{d.candidate}</th><th>{d.reproduced}</th><th>{d.book}</th></tr></thead>
          <tbody>{CANDIDATES.map((c) => <tr key={c}><td>{c} {d.cand_[c]}</td><td>{a.subtraction[c].join(" / ")}</td><td>{STUDY_A_EXPECTED.subtraction[c].join(" / ")}</td></tr>)}</tbody>
        </table>
        <p className="small muted">{d.fixtureNote}</p>
      </section>

      <section className="card">
        <h2>{d.exTitle}</h2>
        <table className="small">
          <thead><tr><th>{d.endpointCol}</th><th>{d.reproduced}</th><th>{d.book}</th></tr></thead>
          <tbody>
            {ENDPOINTS.map((e) => <tr key={e}><td>{d.endpoint_[e]}</td><td>{a.invariantPairs[e]}</td><td>{STUDY_A_EXPECTED.invariantPairs[e]}</td></tr>)}
            <tr><td>{d.joint}</td><td>{a.invariantPairs.joint}</td><td>{STUDY_A_EXPECTED.invariantPairs.joint}</td></tr>
          </tbody>
        </table>
        <p className="small">{d.jointPairs}: {a.jointPairs.map(([i, k]) => `${i}–${k}`).join(", ")}</p>
        <p className="small">{d.classesFull}: {a.fullPanelClasses.length} / {STUDY_A_EXPECTED.fullPanelClasses} — {a.fullPanelClasses.map((g) => `{${g.join(",")}}`).join(" ")}</p>
        <p className="small">{d.classesActive}: {a.activeEither.length} / {STUDY_A_EXPECTED.activeClassesEither} — {a.activeEither.map((g) => `{${g.join(",")}}`).join(" ")}</p>
        <p className="small muted">{d.exNote}</p>
      </section>

      <section className="card">
        <h2>{d.wTitle}</h2>
        <table className="small">
          <thead><tr>{(["A", "P", "L", "R", "contact", "delivery", "cost", "restored"] as const).map((k) => <th key={k}>{d.wCols[k]}</th>)}</tr></thead>
          <tbody>{w.rows.map((r, i) => <tr key={i}><td>{yn(r.A)}</td><td>{yn(r.P)}</td><td>{yn(r.L)}</td><td>{yn(r.R)}</td><td>{yn(r.contact)}</td><td>{yn(r.delivery)}</td><td>{r.cost}</td><td>{yn(r.restored)}</td></tr>)}</tbody>
        </table>
        <ul className="small"><li>{d.wContact}</li><li>{d.wIncidence}</li></ul>
        <p className="small muted">{d.wNote}</p>
      </section>

      <section className="card">
        <h2>{d.studyB}</h2>
        <p className="small">{d.seeds}: {[1, 2, 4, 8].map((n) => <Link key={n} className="chip" aria-current={n === seeds ? "page" : undefined} href={`${base}?seeds=${n}`}>{n}</Link>)} · {b.worlds} {d.worlds}</p>
        <table className="small">
          <thead><tr><th></th>{bKeys.map((k) => <th key={k}>{d.bCols[k]}</th>)}</tr></thead>
          <tbody>{b.rows.map((r) => (
            <tr key={r.arm}><td>{d.arm_[r.arm]}</td>{bKeys.map((k) => (
              <td key={k}>{f2(r[k])}{bookKeys.has(k) ? <span className="muted"> ({f2(STUDY_B_BOOK[r.arm][k as "legit"])})</span> : null}</td>
            ))}</tr>
          ))}</tbody>
        </table>
        <p className="small muted">({d.book})</p>
        <h3>{d.contrasts}</h3>
        <ul className="small">{(Object.keys(d.ct_) as (keyof typeof d.ct_)[]).map((k) => {
          const c = b.contrasts[k];
          return <li key={k}>{d.ct_[k]}: {c.better} / {c.worse} / {c.tie} · {c.meanDiff >= 0 ? "+" : ""}{f2(c.meanDiff)}</li>;
        })}
          <li>{d.holdIncidence.replace("{g}", f2(b.contrasts.holdGains)).replace("{l}", f2(b.contrasts.holdLosses))}</li>
        </ul>
        <h3>{d.cfTitle}</h3>
        <table className="small">
          <thead><tr><th></th><th>{d.cfWithout}</th><th>{d.cfWith}</th></tr></thead>
          <tbody>{(["assisted_scoped", "assisted_dual", "dual_hold"] as const).map((k) => <tr key={k}><td>{d.arm_[k]}</td><td>{f2(b.commonFailure[k].without)}</td><td>{f2(b.commonFailure[k].with)}</td></tr>)}</tbody>
        </table>
        <h3>{d.invTitle}</h3>
        <ul className="small">{(Object.keys(d.inv_) as (keyof typeof d.inv_)[]).map((k) => <li key={k}>{d.inv_[k]}: <strong>{b.invariants[k] ? d.holds : d.fails}</strong></li>)}</ul>
        <p className="small muted">{d.bNote}</p>
      </section>
    </>
  );
}

export default function Page({ params, searchParams }: P) {
  return <Suspense fallback={<p className="muted">…</p>}><Lab params={params} searchParams={searchParams} /></Suspense>;
}
