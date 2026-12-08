import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { can } from "@/lib/auth/permissions";
import { getCase, listDeadlines, listEvents, listHolds } from "@/lib/repo/cases";
import { listAllocations, listCosts } from "@/lib/repo/guarantees";
import { yen, dateTime } from "@/lib/format";
import { CaseEditor, CostForm, DeadlineAdd, DeadlineOutcome, DeleteCaseButton, HoldDecision, HoldRequest, StageControl } from "@/components/org-forms";
import { ClocksView } from "@/components/clocks-view";
import { AccessSection } from "@/components/recourse/access-section";
import { listAccess } from "@/lib/recourse/store";

async function CaseDetail({ params }: { params: PageProps<"/[lang]/org/cases/[id]">["params"] }) {
  const p = await params;
  const { lang, d } = await pageLang(Promise.resolve(p));
  const { user } = await orgUser(lang, "case:read");
  const k = await getCase(user.orgId, p.id);
  if (!k) notFound();
  const [deadlines, events, holds, allocations, costs, access] = await Promise.all([
    listDeadlines(user.orgId, k.id), listEvents(user.orgId, k.id), listHolds(user.orgId, k.id), listAllocations(user.orgId, k.id), listCosts(user.orgId, k.id), listAccess(user.orgId, k.id),
  ]);
  const t = d.org;
  const write = can(user.role, "case:write");
  return (
    <>
      <p><Link href={`/${lang}/org/cases`}>← {t.nav.cases}</Link></p>
      <div className="spread">
        <h1 style={{ margin: 0 }}>{k.ref_code}</h1>
        <span className="row">{k.data_kind === "synthetic" && <span className="badge synthetic">{d.common.syntheticBadge}</span>}<span className="badge">{t.status[k.status]}</span></span>
      </div>
      <dl className="kv" style={{ marginTop: 16 }}>
        <dt>{d.cases.fields.screeningBody}</dt><dd>{k.screening_body ?? "—"}</dd>
        <dt>{d.cases.fields.appliedOn}</dt><dd>{k.applied_on ?? "—"}</dd>
        <dt>{d.cases.fields.refusedOn}</dt><dd>{k.refused_on ?? "—"}</dd>
        <dt>{d.cases.fields.reasonStatus}</dt><dd>{d.cases.reasonStatus[k.reason_status as keyof typeof d.cases.reasonStatus]}{k.refusal_reason ? `: ${k.refusal_reason}` : ""}</dd>
        <dt>{t.appealType}</dt><dd>{k.appeal_type ? t.appealTypes[k.appeal_type as keyof typeof t.appealTypes] : "—"}</dd>
      </dl>
      {k.correction_status === "corrected" && !k.moved_in_on && <p className="notice warn">{d.cases.correctedNotHoused}</p>}
      {k.moved_in_on && <p className="notice good">{d.cases.housed} ({k.moved_in_on})</p>}

      <AccessSection lang={lang} caseId={k.id} access={access} write={write} />

      <h2>{t.legalStages.title}</h2>
      {write ? (
        <StageControl t={t} c={d.common} lang={lang} k={{ id: k.id, version: k.version, moved_in_on: k.moved_in_on }}
          done={{ evidence_submitted_at: k.evidence_submitted_at, reason_acknowledged_at: k.reason_acknowledged_at, decision_revised_at: k.decision_revised_at, remedy_executed_at: k.remedy_executed_at, material_access_restored_at: k.material_access_restored_at }} />
      ) : <p className="muted small">{t.legalStages.note}</p>}

      {write && (<><h2>{d.common.edit}</h2><CaseEditor t={t} c={d.common} cases={d.cases} k={k} /></>)}

      <ClocksView deadlines={deadlines.map((x) => ({ kind: x.kind, dueOn: x.due_on, outcome: x.outcome as "pending" | "met" | "missed" }))} t={d.clocks} kindLabels={d.cases.deadlineKinds} />
      <h3>{d.cases.deadlines}</h3>
      <ul className="list-plain">
        {deadlines.map((x) => (
          <li key={x.id} className="spread">
            <span>{d.cases.deadlineKinds[x.kind]} · {x.due_on} <span className="badge soft">{d.clocks[x.clock as "credit" | "system" | "bodily"][0]}</span> <span className="badge soft">{d.cases.outcome[x.outcome as keyof typeof d.cases.outcome]}</span></span>
            {write && x.outcome === "pending" && <DeadlineOutcome t={t} c={d.common} cases={d.cases} id={x.id} />}
          </li>
        ))}
      </ul>
      {write && <DeadlineAdd t={t} c={d.common} cases={d.cases} caseId={k.id} />}

      <h2>{t.holds}</h2>
      <ul className="list-plain">
        {holds.map((h) => (
          <li key={h.id} className="spread">
            <span>{h.property_label} · {t.holdUntil}: {h.hold_until} · <span className="badge soft">{t.holdStatus[h.status as keyof typeof t.holdStatus]}</span> <span className="small muted">({h.requested_by_name ?? "—"})</span></span>
            <HoldDecision t={t} c={d.common} id={h.id} status={h.status} canDecide={can(user.role, "hold:decide") && h.requested_by !== user.id} />
          </li>
        ))}
      </ul>
      {can(user.role, "hold:request") && <HoldRequest t={t} c={d.common} caseId={k.id} />}

      <h2>{t.guarantors}</h2>
      <p className="small muted">{t.simulationOnly}</p>
      <ul className="list-plain">{allocations.map((a) => <li key={a.id}>{a.guarantor_name} · {yen(a.amount_yen, lang)} · {t.allocStatus[a.status as keyof typeof t.allocStatus]}{a.claim_yen ? ` · ${t.claimAmount}: ${yen(a.claim_yen, lang)}` : ""}</li>)}</ul>

      <h2>{t.costs}</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{t.labels.type}</th><th>{t.costFields.amount}</th><th>{t.costFields.providedBy}</th><th>{t.costFields.borneBy}</th><th>{t.costFields.benefited}</th><th>{t.costFields.decisionHolder}</th><th>{t.costFields.newDependency}</th></tr></thead>
          <tbody>{costs.map((x) => <tr key={x.id}><td>{t.costKinds[x.kind as keyof typeof t.costKinds]}</td><td>{yen(x.amount_yen, lang)}</td><td>{x.provided_by ?? "—"}</td><td>{x.borne_by ?? "—"}</td><td>{x.benefited ?? "—"}</td><td>{x.decision_holder ?? "—"}</td><td>{x.new_dependency ?? "—"}</td></tr>)}</tbody>
        </table>
      </div>
      {can(user.role, "cost:write") && <CostForm t={t} c={d.common} caseId={k.id} />}

      <h2>{t.events}</h2>
      <ul className="list-plain small">{events.map((e) => <li key={e.id}>{dateTime(e.at, lang)} · {t.eventKinds[e.kind as keyof typeof t.eventKinds] ?? e.kind}{e.note ? ` (${t.legalStages[e.note as keyof typeof t.legalStages] ?? e.note})` : ""} · {e.actor ?? "—"}</li>)}</ul>

      {can(user.role, "case:delete") && <p style={{ marginTop: 24 }}><DeleteCaseButton t={t} c={d.common} id={k.id} lang={lang} confirmText={d.cases.confirmDelete} /></p>}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/org/cases/[id]">) {
  return <Suspense fallback={<p className="muted">…</p>}><CaseDetail params={params} /></Suspense>;
}
