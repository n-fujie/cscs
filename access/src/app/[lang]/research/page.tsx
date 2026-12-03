import type { Metadata } from "next";
import { Suspense } from "react";
import { unstable_rethrow } from "next/navigation";
import { pageLang } from "@/lib/page";
import { metrics, syntheticCases } from "@/lib/research/synthetic";
import { K_MIN, surveyAggregate } from "@/lib/repo/public-inputs";
import { pct, t as fmt, yen } from "@/lib/format";
import type { Dict } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/research">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.research.title };
}

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div style={{ margin: "6px 0" }}>
      <div className="spread small"><span>{label}</span><span>{value}</span></div>
      <div className="bar" aria-hidden="true"><i style={{ width: `${max ? (value / max) * 100 : 0}%` }} /></div>
    </div>
  );
}

async function SurveyTotals({ d }: { d: Dict }) {
  let agg;
  try {
    agg = await surveyAggregate();
  } catch (e) {
    unstable_rethrow(e);
    return <p className="muted">{d.common.errorGeneric}</p>;
  }
  if (agg.suppressed) return <p className="muted">{fmt(d.research.surveyTooFew, { k: K_MIN })} (n={agg.n})</p>;
  const sections: [keyof typeof agg.dist, string, readonly string[]][] = [
    ["refusalCount", d.survey.q.refusalCount, d.survey.a.refusalCount],
    ["reasonGiven", d.survey.q.reasonGiven, d.survey.a.reasonGiven],
    ["factors", d.survey.q.factors, d.survey.a.factors],
    ["outcome", d.survey.q.outcome, d.survey.a.outcome],
    ["unnecessaryDocs", d.survey.q.unnecessaryDocs, d.survey.a.unnecessaryDocs],
  ];
  return (
    <>
      <p className="small muted">n = {agg.n}</p>
      {sections.map(([key, q, labels]) => (
        <div key={key} className="card">
          <h3 style={{ marginTop: 0 }}>{q}</h3>
          {labels.map((l, i) => {
            const v = agg.dist[key][i];
            return v < 0 ? <div key={l} className="small muted">{l}: &lt;{K_MIN}</div> : <Bar key={l} label={l} value={v} max={agg.n} />;
          })}
        </div>
      ))}
    </>
  );
}

export default async function ResearchPage({ params }: PageProps<"/[lang]/research">) {
  const { lang, d } = await pageLang(params);
  const m = metrics(syntheticCases());
  const r = d.research.metrics;
  const reasonLabels: Record<string, string> = lang === "ja"
    ? { income: "収入", employment: "雇用形態", arrears: "滞納・債務", no_guarantor: "保証人なし", nationality: "国籍・在留資格", unknown: "不明" }
    : { income: "Income", employment: "Employment type", arrears: "Arrears or debt", no_guarantor: "No guarantor", nationality: "Nationality or residence status", unknown: "Unknown" };
  const lossLabels: Record<string, string> = lang === "ja"
    ? { guarantor: "保証主体", reserve: "準備金", landlord: "貸主", tenant: "入居者" }
    : { guarantor: "Guarantor", reserve: "Reserve", landlord: "Landlord", tenant: "Tenant" };
  const tiles: [string, string][] = [
    [r.refusals, String(m.refusals)],
    [r.appeals, String(m.appeals)],
    [r.daysToCorrection, m.medianDaysToCorrection === null ? "–" : `${m.medianDaysToCorrection}`],
    [r.lostOpportunities, String(m.lostOpportunities)],
    [r.alternativeAccess, String(m.alternativeAccess)],
    [r.movedIn, String(m.movedIn)],
    [r.correctedNotHoused, String(m.correctedNotHoused)],
    [r.retained30, pct(m.retained30.yes, m.retained30.of)],
    [r.retained90, pct(m.retained90.yes, m.retained90.of)],
    [r.interventionCost, yen(m.interventionCostYen, lang)],
    [r.unnecessaryInfo, String(m.unnecessaryInfoRemoved)],
    [r.guaranteeUse, yen(m.guaranteeUsedYen, lang)],
  ];
  return (
    <>
      <h1>{d.research.title}</h1>
      <p className="lead">{d.research.lead}</p>
      <p className="notice small">{d.research.notMeasuredBy}</p>
      <h2>{d.research.syntheticSection} <span className="badge synthetic">{d.common.syntheticBadge}</span></h2>
      <p className="small muted">n = {m.n} (synthetic, seed 20261203)</p>
      <div className="grid grid-3">
        {tiles.map(([label, value]) => <div key={label} className="card"><div className="small muted">{label}</div><div className="stat">{value}</div></div>)}
      </div>
      <div className="grid grid-2" style={{ marginTop: 12 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>{r.reasons}</h3>
          {Object.entries(m.reasons).map(([k, v]) => <Bar key={k} label={reasonLabels[k]} value={v} max={m.refusals} />)}
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>{r.lossDistribution}</h3>
          {Object.entries(m.lossDistribution).map(([k, v]) => <Bar key={k} label={lossLabels[k]} value={v} max={Math.max(1, ...Object.values(m.lossDistribution))} />)}
          <p className="small muted">{r.ruleChangeDurability}: {d.common.notImplemented}</p>
        </div>
      </div>
      <h2>{d.research.surveySection} <span className="badge">{d.common.realBadge}</span></h2>
      <Suspense fallback={<p className="muted">{d.common.loading}</p>}><SurveyTotals d={d} /></Suspense>
    </>
  );
}

