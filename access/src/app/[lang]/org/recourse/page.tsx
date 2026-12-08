import { Suspense } from "react";
import Link from "next/link";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { orgFunnel } from "@/lib/recourse/store";
import { rcDict } from "@/lib/recourse/i18n";
import { CHAIN, panel, sixCase, type Scenario } from "@/lib/recourse/core";
import { yen } from "@/lib/format";
import { Panel2Section } from "@/components/recourse/panel2-section";
import { PROFILES, type Profile } from "@/lib/recourse/panel2";

const SUBSETS: Record<string, ((s: Scenario) => boolean) | undefined> = {
  all: undefined, scarce: (s) => s.scarce, ample: (s) => !s.scarce, capture: (s) => s.capture, drift: (s) => s.drift, small_facility: (s) => s.smallFacility, shock: (s) => s.shock,
};
const f1 = (n: number) => n.toFixed(1);

async function Recourse({ params, searchParams }: { params: PageProps<"/[lang]/org/recourse">["params"]; searchParams: PageProps<"/[lang]/org/recourse">["searchParams"] }) {
  const { lang } = await pageLang(params);
  const { user } = await orgUser(lang, "case:read");
  const sp = await searchParams;
  const d = rcDict(lang);
  const seedsN = Math.min(8, Math.max(1, Number(sp.seeds) || 2));
  const subset = typeof sp.subset === "string" && sp.subset in SUBSETS ? sp.subset : "all";
  const fun = await orgFunnel(user.orgId);
  const sim = panel(Array.from({ length: seedsN }, (_, i) => i), SUBSETS[subset]);
  const six = sixCase();
  const stages = ["reached", "approved_conditional", ...CHAIN];
  const base = `/${lang}/org/recourse`;
  return (
    <>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      <section className="card">
        <h2>{d.limits}</h2>
        <ul>{d.limit_.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>

      <h2>{d.funnel}</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{d.stage}</th><th>{d.allCases}</th><th>{d.route_.platform}</th><th>{d.route_.staffed}</th></tr></thead>
          <tbody>
            <tr><td>{d.cases}</td><td>{fun.all.cases}</td><td>{fun.platform.cases}</td><td>{fun.staffed.cases}</td></tr>
            {stages.map((s) => <tr key={s}><td>{d.stage_[s]}</td><td>{fun.all.stages[s]}</td><td>{fun.platform.stages[s]}</td><td>{fun.staffed.stages[s]}</td></tr>)}
            <tr><td><strong>{d.approvedNotMovedIn}</strong></td><td>{fun.all.approvedNotMovedIn}</td><td>{fun.platform.approvedNotMovedIn}</td><td>{fun.staffed.approvedNotMovedIn}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="small muted">{d.funnelNote}</p>

      <h2>{d.sim} <span className="badge synthetic">synthetic</span></h2>
      <p className="small">{d.simIntro}</p>
      <p className="small">{d.seeds}: {[1, 2, 4, 8].map((n) => <Link key={n} className="chip" aria-current={n === seedsN ? "page" : undefined} href={`${base}?seeds=${n}&subset=${subset}`}>{n}</Link>)}</p>
      <p className="small">{d.subset}: {Object.keys(SUBSETS).map((k) => <Link key={k} className="chip" aria-current={k === subset ? "page" : undefined} href={`${base}?seeds=${seedsN}&subset=${k}`}>{d.subset_[k]}</Link>)}</p>
      <div className="table-wrap">
        <table className="table small">
          <thead><tr><th>{d.arm}</th><th>{d.approvals}</th><th>{d.moveIns}</th><th>{d.gains}</th><th>{d.losses}</th><th>{d.net}</th><th>{d.guarantees}</th><th>{d.fundDenials}</th><th>{d.negative}</th><th>{d.opCost}</th><th>{d.actCost}</th><th>{d.ownerFees}</th></tr></thead>
          <tbody>{sim.rows.map((r) => (
            <tr key={r.arm}><td>{d.arm_[r.arm]}</td><td>{f1(r.approvals)}</td><td>{f1(r.moveIns)}</td><td>{f1(r.gains)}</td><td>{f1(r.losses)}</td><td>{f1(r.net)}</td><td>{f1(r.guarantees)}</td><td>{f1(r.fundDenials)}</td><td>{r.negative}/{r.runs}</td><td>{yen(Math.round(r.operatorCost), lang)}</td><td>{yen(Math.round(r.actionCost), lang)}</td><td>{yen(Math.round(r.ownerFees), lang)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <ul className="small">
        <li>{d.perReferrals} {sim.conditions} {d.conditions}</li>
        <li>{d.invariants}: {sim.violations.length} {d.violations}</li>
        <li>{d.staffedSame}: {sim.staffedIdentical ? d.yes : d.no} · {d.platformCost}: {yen(Math.round(sim.platformCostPerRun), lang)}</li>
      </ul>
      <p className="small muted">{d.simNote}</p>
      {sp.panel === "2" ? (
        <Panel2Section lang={lang} base={base} seedsN={seedsN} profile={typeof sp.profile === "string" && (PROFILES as readonly string[]).includes(sp.profile) ? (sp.profile as Profile) : "joint_stress"} />
      ) : (
        <p className="small"><Link href={`${base}?panel=2&profile=joint_stress&seeds=2`}>{lang === "ja" ? "第二パネル（制度的ストレステスト）を表示" : "Show the second panel (institutional stress tests)"}</Link></p>
      )}

      <section className="card">
        <h2>{d.sixCase}</h2>
        <ul className="small">
          <li>{d.six_.committed}: {yen(six.committed, lang)}</li>
          <li>{d.six_.reachable}: {yen(six.coveringReachable, lang)}</li>
          <li>{d.six_.additional}: {six.additional} / {six.successes}</li>
          <li>{d.six_.residual}: {yen(six.residual, lang)}</li>
        </ul>
        <p className="small">{d.sixNote}</p>
      </section>
    </>
  );
}

export default function Page({ params, searchParams }: PageProps<"/[lang]/org/recourse">) {
  return <Suspense fallback={<p className="muted">…</p>}><Recourse params={params} searchParams={searchParams} /></Suspense>;
}
