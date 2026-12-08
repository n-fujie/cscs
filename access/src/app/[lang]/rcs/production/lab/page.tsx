import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { PrNav } from "@/components/production/pr-nav";
import { prDict } from "@/lib/production/i18n";
import { allocationCountermodel, cashTransferCountermodel, franchiseWitness, labourCountermodel, nonmonetaryGate, STUDY_I_EXPECTED, studyOne } from "@/lib/production/core";

async function Lab({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await rcsLang(params);
  await memberPage(lang);
  const d = prDict(lang);
  const s1 = studyOne();
  const lab = labourCountermodel();
  const cash = cashTransferCountermodel();
  const gate = nonmonetaryGate();
  const alloc = allocationCountermodel();
  const fr = franchiseWitness();
  const pf = (b: boolean) => (b ? d.passes : d.fails);
  return (
    <>
      <h1>{d.nav.lab}</h1>
      <PrNav lang={lang} d={d} active="lab" />
      <p>{d.labIntro}</p>
      <section className="card">
        <h2>{d.studyI}</h2>
        <table className="small">
          <thead><tr><th>{d.gate}</th><th>{d.reproduced}</th><th>{d.book}</th></tr></thead>
          <tbody>{(Object.keys(STUDY_I_EXPECTED) as (keyof typeof STUDY_I_EXPECTED)[]).map((k) => (
            <tr key={k}><td>{d.si_[k]}</td><td>{s1[k]}</td><td>{STUDY_I_EXPECTED[k]}</td></tr>
          ))}</tbody>
        </table>
        <p className="small">{d.studyINote}</p>
      </section>
      <section className="card">
        <h2>{d.labourTitle}</h2>
        <ul className="small"><li>{d.withLabour}: v = ({lab.withLabour.join(", ")})</li><li>{d.withoutLabour}: v = ({lab.withoutLabour.join(", ")})</li></ul>
        <p className="small">{d.labourNote}</p>
      </section>
      <section className="card">
        <h2>{d.cashTitle}</h2>
        <table className="small">
          <thead><tr><th></th><th>{d.plant}</th><th>{d.buyersEach}</th><th>{d.total}</th></tr></thead>
          <tbody>
            <tr><th>{d.before}</th><td>{cash.before.plant}</td><td>{cash.before.buyers[0]}</td><td>{cash.totalBefore}</td></tr>
            <tr><th>{d.after}</th><td>{cash.after.plant}</td><td>{cash.after.buyers[0]}</td><td>{cash.totalAfter}</td></tr>
          </tbody>
        </table>
        <p className="small">{d.cashNote}</p>
      </section>
      <section className="card">
        <h2>{d.gateTitle}</h2>
        <table className="small">
          <thead><tr><th></th><th>{d.receipts}</th><th>{d.total}</th></tr></thead>
          <tbody>
            <tr><th>{d.gateRule}</th><td>{gate.gate.join(" · ")}</td><td>{gate.totalGate}</td></tr>
            <tr><th>{d.rotateRule}</th><td>{gate.rotate.join(" · ")}</td><td>{gate.totalRotate}</td></tr>
          </tbody>
        </table>
        <p className="small">{d.gateNote}</p>
      </section>
      <section className="card">
        <h2>{d.allocTitle}</h2>
        <ul className="small">
          <li>{d.market}: {alloc.market} · {d.unsold}: {alloc.unsold}</li>
          <li>{d.entitlement}: {alloc.entitlement}</li>
          <li>{d.shock}: {alloc.shockEntitlement} / {alloc.shockUnmet}</li>
        </ul>
        <p className="small">{d.allocNote}</p>
      </section>
      <section className="card">
        <h2>{d.franTitle}</h2>
        <ul className="small">
          <li>{d.inclusive}: {fr.inclusive.yes}/{fr.inclusive.of} — {pf(fr.inclusive.passes)}</li>
          <li>{d.restricted}: {fr.restricted.yes}/{fr.restricted.of} — {pf(fr.restricted.passes)}</li>
        </ul>
        <p className="small">{d.franNote}</p>
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Lab params={params} /></Suspense>;
}
