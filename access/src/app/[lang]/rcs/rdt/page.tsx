import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rdtView } from "@/lib/rcs/rdt";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { ActionForm } from "@/components/rcs/action-form";

async function Rdt({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const d = p2Dict(lang), r = d.rdt, o = d.opp;
  const v = await rdtView(me.id, me.id);
  const ex = v.axes.actual_exclusion;
  const groups: [string, { id: string; title: string; status: string }[]][] = [
    [r.byCriteria, v.preserved.byCriteria], [r.viaGuarantee, v.preserved.viaGuarantee], [r.viaAssistance, v.preserved.viaAssistance], [r.resumed, v.preserved.resumedAfterPause],
  ];
  return (
    <>
      <h1>{r.title}</h1>
      <p className="notice small">{r.intro}</p>
      <div className="grid grid-2">
        <section className="card">
          <h2>{r.axes}</h2>
          <ul className="details-list">{Object.entries(v.axes).map(([k, s]) => (
            <li key={k}><strong>{label(r.axis_, k)}</strong><br />
              <span className="small">{label(d.claimStatus, s.status)}{s.level && <> · {label(d.level, s.level)}</>} · {s.observations}</span></li>
          ))}</ul>
          <p className="small"><strong>{r.feasibility}</strong>: {label(r.feas_, v.threshold.feasibility)} · <strong>{r.economic}</strong>: {label(r.feas_, v.threshold.economicThreshold)}</p>
          <p><span className={ex.exclusionEstablished ? "state warn" : "state dim"}>{ex.exclusionEstablished ? r.established : r.notEstablished}</span></p>
        </section>
        <section className="card">
          <h2>{r.preserved}</h2>
          {groups.map(([title, xs]) => (
            <div key={title}><p className="small"><strong>{title}</strong>: {xs.length}</p>
              {xs.length > 0 && <ul className="small">{xs.map((x) => <li key={x.id + title}>{x.title} · {label(o.pstatus_, x.status)}</li>)}</ul>}</div>
          ))}
          <p className="small"><strong>{r.rules}</strong>: {v.ruleChanges.length ? v.ruleChanges.map((c) => `${c.code} v${c.version} (${label(t.enums.rstatus, c.status)})`).join(", ") : "—"}</p>
        </section>
      </div>
      <h2>{r.observations}</h2>
      {v.observations.length === 0 ? <p className="muted">—</p> : (
        <ul className="details-list">{v.observations.map((x) => (
          <li key={x.id}><p className="small"><strong>{label(r.axis_, x.axis)}</strong> · {label(d.claimStatus, x.status)} · {label(d.level, x.evidence_level)} · {label(r.vis_, x.visibility)}{x.occurred_at && <> · {when(x.occurred_at, lang)}</>}</p>
            <p className="small muted">{x.context}{x.institution && <> · {x.institution}</>}</p><p>{x.description}</p>{x.stated_reason && <p className="small">{r.reason}: {x.stated_reason}</p>}</li>
        ))}</ul>
      )}
      <ActionForm endpoint="/api/v1/rcs/rdt" labels={labels(t, r.add)} title={r.add} fields={[
        { name: "axis", label: r.axis, type: "select", options: opts(r.axis_) },
        { name: "context", label: r.context, type: "text", required: true, maxLength: 500 },
        { name: "institution", label: r.institution, type: "text", maxLength: 200 },
        { name: "status", label: r.status, type: "select", options: opts(d.claimStatus).filter(([k]) => k !== "claimed") },
        { name: "evidenceLevel", label: r.level, type: "select", options: opts(d.level) },
        { name: "description", label: r.description, type: "textarea", required: true, maxLength: 4000 },
        { name: "statedReason", label: r.reason, type: "textarea", maxLength: 2000 },
        { name: "occurredAt", label: r.occurred, type: "datetime" },
        { name: "visibility", label: r.visibility, type: "select", options: opts(r.vis_) },
      ]} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/rdt">) {
  return <Suspense fallback={<p className="muted">…</p>}><Rdt params={params} /></Suspense>;
}
