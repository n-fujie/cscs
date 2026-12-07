import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { memberPage } from "@/lib/rcs/auth";
import { auditDetail } from "@/lib/rcs/audits";
import { ApiError } from "@/lib/http";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";

const ACTIONS: Record<string, Record<string, string[]>> = {
  claimant: { draft: ["start_review", "withdraw"], under_review: ["consent_publication", "withdraw"], findings_recorded: ["consent_publication", "publish", "withdraw"], published: ["close"] },
  reviewer: { findings_recorded: ["publish"] },
};
const KINDS: Record<string, string[]> = {
  claimant: ["evidence", "response", "correction", "objection"], respondent: ["evidence", "counterevidence", "response", "correction", "objection"],
  reviewer: ["counterevidence", "correction", "finding", "objection_decision"], member: [],
};

async function Audit({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  const { me } = await memberPage(lang);
  const d = p2Dict(lang), a = d.audit;
  let r: Awaited<ReturnType<typeof auditDetail>>;
  try { r = await auditDetail(me.id, id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
  const x = r.audit, L = labels(t);
  const respondent = x.respondent_handle ? `@${x.respondent_handle}` : x.respondent_entity ?? x.respondent_label ?? "—";
  const mineAsReviewer = r.reviewers.find((v) => v.reviewer_id === me.id && v.status === "active");
  const kinds = KINDS[r.role] ?? [];
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/audit`}>← {a.title}</Link></p>
      <h1>{label(a.concern_, x.concern)}</h1>
      <p className="notice small">{a.intro}</p>
      <div className="card">
        <p className="row"><span className="state solid">{label(a.status_, x.status)}</span><span className="state dim">{a.role}: {label(a.role_, r.role)}</span></p>
        {x.work_title && <p className="small">{x.work_title}</p>}
        <p className="small muted">{a.respondent}: {respondent}{x.respondent_deadline && <> · {a.deadline}: {when(x.respondent_deadline, lang)}</>}</p>
        {"respondentNote" in x && x.respondentNote && <p className="small muted">{x.respondentNote}</p>}
        {r.role !== "member" && <p>{x.summary}</p>}
        {x.ghost_conditions?.length > 0 && <p className="small">{a.ghost}: {x.ghost_conditions.map((g: string) => label(a.ghost_, g)).join(", ")}</p>}
        <div className="row">{(ACTIONS[r.role]?.[x.status] ?? []).filter((k) => !(k === "consent_publication" && x.claimant_consents_publication)).map((k) => (
          <ActionButton key={k} endpoint={`/api/v1/rcs/audits/${id}`} body={{ action: k }} label={label(a.act, k)} labels={L} />
        ))}</div>
      </div>

      <h2>{a.aspects}</h2>
      {Object.keys(r.aspects).length === 0 ? <p className="muted">{a.none}</p> : (
        <div className="table-wrap"><table className="table"><tbody>{Object.entries(r.aspects).map(([k, s]) => (
          <tr key={k}><td>{label(a.aspect_, k)}</td>
            <td>{s.agreed ? <span className="state solid">{a.agreed}: {label(d.claimStatus, s.agreed)}</span> : <span className="state dim">{a.noAgreement}</span>}</td>
            <td className="small">{Object.entries(s.statuses).map(([st, n]) => `${label(d.claimStatus, st)} ×${n}`).join(", ")} · {s.levels.map((l) => l[0]).join("")}</td></tr>
        ))}</tbody></table></div>
      )}

      {r.publication && (
        <>
          <h2>{a.publication}</h2>
          <ul className="details-list">{r.publication.map((c) => (
            <li key={c.check}><span className={c.passed ? "state solid" : "state warn"}>{c.passed ? a.passed : a.failed}</span> {label(a.check_, c.check)} <span className="small muted">— {c.detail}</span></li>
          ))}</ul>
        </>
      )}

      <h2>{a.reviewers}</h2>
      {r.reviewers.length === 0 ? <p className="muted">{a.none}</p> : (
        <ul className="small">{r.reviewers.map((v) => (
          <li key={v.reviewer_id}>@{v.handle ?? "—"}{v.affiliation && <> ({v.affiliation})</>} · {v.status} · {v.independent ? a.independent : <span className="state warn">{a.notCounted}: {v.independence_issues.map((i) => label(t.enums.issue, i.split(":").pop())).join(", ")}</span>}
            {v.coi_statement && <> · {a.coi}: {v.coi_statement}</>}</li>
        ))}</ul>
      )}
      {mineAsReviewer && <ActionButton endpoint={`/api/v1/rcs/audits/${id}/reviewers`} body={{ action: "recuse" }} label={a.recuse} labels={L} />}

      <h2>{a.items}</h2>
      {r.items.length === 0 ? <p className="muted">{a.none}</p> : (
        <ul className="details-list">{r.items.map((i) => (
          <li key={i.id}>
            <p className="small"><strong>{label(a.kind_, i.kind)}</strong> · @{i.author_handle ?? "—"} · {when(i.created_at, lang)} · <span className="mono">{i.id.slice(0, 8)}</span>
              {i.aspect && <> · {label(a.aspect_, i.aspect)}</>}{i.finding_status && <> · {label(d.claimStatus, i.finding_status)}</>}{i.evidence_level && <> · {label(d.level, i.evidence_level)}</>}
              {i.responds_to && <> · → <span className="mono">{i.responds_to.slice(0, 8)}</span></>}</p>
            <p>{i.body}</p>
          </li>
        ))}</ul>
      )}
      {kinds.length > 0 && !["withdrawn", "closed"].includes(x.status) && (
        <ActionForm endpoint={`/api/v1/rcs/audits/${id}/items`} labels={labels(t, a.addItem)} title={a.addItem} fields={[
          { name: "kind", label: a.kind, type: "select", options: kinds.map((k) => [k, label(a.kind_, k)]) },
          { name: "aspect", label: a.aspect, type: "select", options: [["", "—"], ...opts(a.aspect_)] },
          { name: "findingStatus", label: a.findingStatus, type: "select", options: [["", "—"], ...opts(d.claimStatus).filter(([k]) => k !== "claimed")] },
          { name: "evidenceLevel", label: a.evidenceLevel, type: "select", options: [["", "—"], ...opts(d.level)] },
          { name: "respondsTo", label: a.respondsTo, type: "select", options: [["", "—"], ...r.items.map((i) => [i.id, `${label(a.kind_, i.kind)} · ${i.id.slice(0, 8)}`] as [string, string])] },
          { name: "body", label: a.body, type: "textarea", required: true, maxLength: 8000 },
        ]} />
      )}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/audit/[id]">) {
  return <Suspense fallback={<p className="muted">…</p>}><Audit params={params} /></Suspense>;
}
