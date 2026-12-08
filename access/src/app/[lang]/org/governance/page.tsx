import { Suspense } from "react";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { can } from "@/lib/auth/permissions";
import { governanceState, listAssessments, listItems } from "@/lib/repo/governance";
import { dateTime } from "@/lib/format";
import { GovernanceItemForm, MhegClosingForm, MhegCreate, MhegDetermination, MhegItemEditor, StepForm } from "@/components/org-forms";
import { MHEG_CLOSING, MHEG_GUARANTEES, MHEG_STAGES } from "@/lib/mheg";

async function Governance({ params }: { params: PageProps<"/[lang]/org/governance">["params"] }) {
  const { lang, d } = await pageLang(params);
  const { user } = await orgUser(lang, "governance:read");
  const [items, assessments] = await Promise.all([listItems(user.orgId), listAssessments(user.orgId)]);
  const t = d.org;
  const write = can(user.role, "governance:write");
  return (
    <>
      <h1>{t.governanceTitle}</h1>
      <p className="small muted">{t.stages.proposal} → {t.stages.objection} → {t.stages.response} → {t.stages.authorization} → {t.stages.promise} → {t.stages.decision} → {t.stages.enforcement} → {t.stages.repair}</p>
      {items.map((it) => {
        const st = governanceState(it.steps.map((s) => s.stage));
        return (
          <div key={it.id} className="card">
            <div className="spread">
              <strong>{it.title}</strong>
              <span className="row">
                {it.data_kind === "synthetic" && <span className="badge synthetic">{d.common.syntheticBadge}</span>}
                {st.accepted && <span className="badge">{t.accepted}</span>}
                {st.implemented && <span className="badge">{t.implemented}</span>}
              </span>
            </div>
            {it.description && <p className="small">{it.description}</p>}
            {st.accepted && !st.implemented && <p className="notice warn small">{t.acceptedNotImplemented}</p>}
            <ol className="small">{it.steps.map((s) => <li key={s.id}>{t.stages[s.stage as keyof typeof t.stages]} · {dateTime(s.at, lang)}{s.note ? ` · ${s.note}` : ""}</li>)}</ol>
            {write && <StepForm t={t} c={d.common} itemId={it.id} />}
          </div>
        );
      })}
      {write && <><h2>{t.newItem}</h2><GovernanceItemForm t={t} c={d.common} kinds={d.governance.kinds} /></>}

      <h2>{t.mheg}</h2>
      <p className="notice small">{t.mhegNote}</p>
      {can(user.role, "mheg:write") && <MhegCreate t={t} c={d.common} />}
      {assessments.map((a) => {
        const mw = can(user.role, "mheg:write");
        const answers = { access: [a.access_answer, a.access_answered_on], rule: [a.rule_answer, a.rule_answered_on], next: [a.next_answer, a.next_answered_on] } as const;
        return (
          <div key={a.id} className="card">
            <div className="spread">
              <strong>{a.subject}</strong>
              <span className={`state${a.verdict === "defeated" ? " warn" : ""}`}>{t.mhegVerdict[a.verdict]}</span>
            </div>
            <p className="small">
              {t.mhegKind[a.decision_kind]}
              {a.treatment && <> · {t.mhegF.treatment}: {a.treatment}</>}
              {a.decision_date && <> · {t.mhegF.decisionDate}: {a.decision_date}</>}
              {a.opportunity && <> · {t.mhegF.opportunity}: {a.opportunity}</>}
              {a.jurisdiction && <> · {t.mhegF.jurisdiction}: {a.jurisdiction}</>}
              {a.authority && <> · {t.mhegF.authority}: {a.authority}</>}
            </p>
            {a.high_impact === null
              ? (mw ? <MhegDetermination t={t} c={d.common} assessmentId={a.id} /> : null)
              : <p className="small"><strong>{t.mhegF.highImpact}</strong> {a.high_impact ? t.mhegF.yes : t.mhegF.no} — {a.high_impact_reason}</p>}
            {a.high_impact && MHEG_STAGES.map((stage) => (
              <section key={stage}>
                <h3>{t.mhegStage[stage]}</h3>
                <table className="table"><tbody>
                  {MHEG_GUARANTEES.map((g, idx) => ({ g, no: idx + 1 })).filter(({ g }) => g.stage === stage).map(({ g, no }) => {
                    const i = a.items.find((x) => x.condition_no === no)!;
                    const hist = a.history.filter((h) => h.condition_no === no);
                    return (
                      <tr key={no}>
                        <td><strong>{no}. {t.mhegG[g.key]}</strong><br /><span className="small muted">{t.mhegGHint[g.key]}</span></td>
                        <td>
                          <span className={`state${i.status === "contradicted" ? " warn" : ""}`}>{t.mhegStatus[i.status as keyof typeof t.mhegStatus]}</span>
                          <span className="small"> · {t.mhegBasis[i.basis as keyof typeof t.mhegBasis]}</span>
                          <ul className="small">
                            {i.criterion && <li>{t.mhegF.criterion}: {i.criterion}</li>}
                            {i.responsible && <li>{t.mhegF.responsible}: {i.responsible}</li>}
                            {i.evidence && <li>{t.mhegF.evidence}: {i.evidence}</li>}
                            {i.evidence_challenge && <li>{t.mhegF.evidenceChallenge}: {i.evidence_challenge}</li>}
                            {i.next_review && <li>{t.mhegF.nextReview}: {i.next_review}</li>}
                          </ul>
                          {hist.length > 1 && (
                            <details><summary className="small">{t.mhegF.history} ({hist.length - 1})</summary>
                              <ol className="small muted">{hist.slice(0, -1).map((h) => <li key={h.recorded_at}>{dateTime(h.recorded_at, lang)} · {t.mhegStatus[h.status as keyof typeof t.mhegStatus]}{h.evidence ? ` · ${h.evidence}` : ""}</li>)}</ol>
                            </details>
                          )}
                          {mw && <MhegItemEditor t={t} c={d.common} assessmentId={a.id} item={i} />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody></table>
              </section>
            ))}
            <h3>{t.mhegF.closing}</h3>
            <ol className="small">
              {MHEG_CLOSING.map((k) => (
                <li key={k}>
                  <strong>{t.mhegF.closingQ[k]}</strong>
                  {answers[k][0]
                    ? <> {answers[k][0]} <span className="muted">({answers[k][1]})</span></>
                    : <> <span className="state dim">{t.mhegF.open}</span>{k === "next" && <span className="muted"> — {t.mhegF.nextHint}</span>}{mw && <MhegClosingForm t={t} c={d.common} assessmentId={a.id} question={k} />}</>}
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/org/governance">) {
  return <Suspense fallback={<p className="muted">…</p>}><Governance params={params} /></Suspense>;
}
