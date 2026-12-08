import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { RsNav } from "@/components/rsrs/rs-nav";
import { rsDict } from "@/lib/rsrs/i18n";
import { accountingModel, benchmark } from "@/lib/rsrs/core";

const f = (n: number) => (Math.round(n * 1000) / 1000).toString();

async function Lab({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await rcsLang(params);
  await memberPage(lang);
  const d = rsDict(lang);
  const acc = accountingModel();
  const b = benchmark(64);
  return (
    <>
      <h1>{d.nav.lab}</h1>
      <RsNav lang={lang} d={d} active="lab" />
      <p>{d.labIntro}</p>
      <section className="card">
        <h2>{d.accounting}</h2>
        <table className="small">
          <thead><tr><th>{d.policyCol}</th><th>{d.human}</th><th>{d.unmetH}</th><th>{d.freeH}</th><th>{d.access}</th></tr></thead>
          <tbody>{acc.means.map((m) => <tr key={m.policy}><td>{d.acc_[m.policy]}</td><td>{f(m.human)}</td><td>{f(m.unmet)}</td><td>{f(m.free)}</td><td>{f(m.access)}</td></tr>)}</tbody>
        </table>
        <p className="small">{acc.records} {d.records} · {d.violations}: {acc.violations.length}</p>
        <p className="small">{d.accNote}</p>
      </section>
      <section className="card">
        <h2>{d.bench}</h2>
        <ul className="small">
          <li>{d.meanGreedy}: {f(b.meanGreedy)}</li><li>{d.meanExact}: {f(b.meanExact)}</li>
          <li>{d.positiveRegret}: {b.positiveRegret}/{b.instances}</li><li>{d.equal}: {b.equal}/{b.instances}</li>
        </ul>
        <p className="small">{d.benchNote}</p>
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Lab params={params} /></Suspense>;
}
