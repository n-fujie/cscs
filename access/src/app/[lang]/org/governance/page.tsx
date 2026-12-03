import { Suspense } from "react";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { can } from "@/lib/auth/permissions";
import { governanceState, listAssessments, listItems } from "@/lib/repo/governance";
import { dateTime } from "@/lib/format";
import { GovernanceItemForm, MhegCreate, MhegItemEditor, StepForm } from "@/components/org-forms";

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
      {assessments.map((a) => (
        <div key={a.id} className="card">
          <strong>{a.subject}</strong>
          <table className="table"><tbody>
            {a.items.map((i) => (
              <tr key={i.condition_no}>
                <td>MHEG {i.condition_no}</td>
                <td>{can(user.role, "mheg:write") ? <MhegItemEditor t={t} c={d.common} assessmentId={a.id} item={i} /> : `${t.mhegBasis[i.basis as keyof typeof t.mhegBasis]} · ${t.mhegStatus[i.status as keyof typeof t.mhegStatus]}`}</td>
              </tr>
            ))}
          </tbody></table>
        </div>
      ))}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/org/governance">) {
  return <Suspense fallback={<p className="muted">…</p>}><Governance params={params} /></Suspense>;
}
