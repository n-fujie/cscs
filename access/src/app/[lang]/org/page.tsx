import { Suspense } from "react";
import Link from "next/link";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { orgStats } from "@/lib/repo/org-research";
import { listDeadlines, listHolds, listCases } from "@/lib/repo/cases";
import { todayIso, daysBetween } from "@/lib/clocks";

async function Dashboard({ params }: { params: PageProps<"/[lang]/org">["params"] }) {
  const { lang, d } = await pageLang(params);
  const { user } = await orgUser(lang, "case:read");
  const [s, deadlines, holds, cases] = await Promise.all([orgStats(user.orgId), listDeadlines(user.orgId), listHolds(user.orgId), listCases(user.orgId)]);
  const today = todayIso();
  const refOf = new Map(cases.map((c) => [c.id, c.ref_code]));
  const soon = deadlines.filter((x) => x.outcome === "pending" && daysBetween(today, x.due_on) <= 7);
  const pending = holds.filter((h) => h.status === "requested");
  const t = d.org;
  const tiles: [string, number][] = [[t.openCases, s.open], [t.housedCases, s.housed], [t.dueSoon, s.dueSoon], [t.pendingHolds, s.pendingHolds]];
  return (
    <>
      <h1>{t.dashboard}</h1>
      <p className="muted small">{user.orgName} · {user.displayName} ({t.roles[user.role]}) {s.synthetic > 0 && <span className="badge synthetic">{d.common.syntheticBadge}: {s.synthetic}/{s.total}</span>}</p>
      <div className="grid grid-3">{tiles.map(([l, v]) => <div key={l} className="card"><div className="small muted">{l}</div><div className="stat">{v}</div></div>)}</div>
      <h2>{t.dueSoon}</h2>
      {soon.length === 0 ? <p className="muted">{d.clocks.noDeadlines}</p> : (
        <ul className="list-plain">{soon.map((x) => (
          <li key={x.id} className="spread">
            <span><Link href={`/${lang}/org/cases/${x.case_id}`}>{refOf.get(x.case_id)}</Link> · {d.cases.deadlineKinds[x.kind]} · {x.due_on}</span>
            <span className={daysBetween(today, x.due_on) < 0 ? "error-text" : "small"}>{daysBetween(today, x.due_on)} {d.common.days}</span>
          </li>
        ))}</ul>
      )}
      <h2>{t.pendingHolds}</h2>
      {pending.length === 0 ? <p className="muted">—</p> : (
        <ul className="list-plain">{pending.map((h) => <li key={h.id}><Link href={`/${lang}/org/cases/${h.case_id}`}>{refOf.get(h.case_id)}</Link> · {h.property_label} · {h.hold_until}</li>)}</ul>
      )}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/org">) {
  return <Suspense fallback={<p className="muted">…</p>}><Dashboard params={params} /></Suspense>;
}
