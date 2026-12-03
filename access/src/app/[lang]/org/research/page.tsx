import { Suspense } from "react";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { orgStats } from "@/lib/repo/org-research";
import { pct, yen } from "@/lib/format";

async function OrgResearch({ params }: { params: PageProps<"/[lang]/org/research">["params"] }) {
  const { lang, d } = await pageLang(params);
  const { user } = await orgUser(lang, "org_research:read");
  const s = await orgStats(user.orgId);
  const r = d.research.metrics;
  const rows: [string, string][] = [
    [d.org.nav.cases, String(s.total)],
    [r.appeals, String(s.appealed)],
    [d.cases.correction.corrected, String(s.corrected)],
    [r.correctedNotHoused, String(s.correctedNotHoused)],
    [r.movedIn, String(s.housed)],
    [d.org.legalStages.material_access_restored_at, String(s.restored)],
    [r.retained30, pct(s.retained30Yes, s.housed)],
    [r.retained90, pct(s.retained90Yes, s.housed)],
    [d.cases.outcome.missed, String(s.missedDeadlines)],
    [r.interventionCost, yen(s.costYen, lang)],
    [d.org.costKinds.loss, yen(s.lossYen, lang)],
  ];
  return (
    <>
      <h1>{d.org.researchTitle}</h1>
      {s.synthetic > 0 && <p className="notice warn small"><span className="badge synthetic">{d.common.syntheticBadge}</span> {s.synthetic}/{s.total}</p>}
      <p className="small muted">{d.research.notMeasuredBy}</p>
      <table className="table"><tbody>{rows.map(([a, b]) => <tr key={a}><td>{a}</td><td style={{ textAlign: "right" }}>{b}</td></tr>)}</tbody></table>
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/org/research">) {
  return <Suspense fallback={<p className="muted">…</p>}><OrgResearch params={params} /></Suspense>;
}
