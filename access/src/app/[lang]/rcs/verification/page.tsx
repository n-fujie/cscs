import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { listRequests } from "@/lib/rcs/verification";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";

async function Verification({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const reqs = await listRequests(me.id);
  const v = t.ver, e = t.enums;
  return (
    <>
      <h1>{v.title}</h1>
      <p className="notice small">{v.rule}</p>
      {reqs.length === 0 && <p className="muted">{v.none}</p>}
      {reqs.map((r) => {
        const mine = r.verifications.find((x) => x.verifier_id === me.id && x.status === "active");
        const st = r.summary.state;
        return (
          <section key={r.id} className="card">
            <div className="spread">
              <strong>{label(e.reqKind, r.kind)} · <Link href={`/${lang}/rcs/registry/${r.work_id}`}>{r.work_title}</Link></strong>
              <span className={st === "supported" ? "state solid" : st === "contested" || st === "not_supported" ? "state warn" : "state"}>{label(e.summary, st)}</span>
            </div>
            <p>{r.question}</p>
            <p className="small muted">{label(e.target, r.target_type)} · {r.requester_handle ? `@${r.requester_handle}` : "—"} · {when(r.created_at, lang)} · {v.independent}: {r.summary.independent.supports}/{r.summary.independent.doesNotSupport}/{r.summary.independent.inconclusive} · {v.notIndependent}: {r.summary.nonIndependent}</p>
            {r.owner_response && <p className="small"><strong>{v.response}:</strong> {r.owner_response}</p>}
            {r.owner_id === me.id && <ActionForm compact endpoint={`/api/v1/rcs/requests/${r.id}/respond`} labels={labels(t, v.respond)} fields={[{ name: "response", label: v.response, type: "text", required: true, maxLength: 4000 }]} />}
            <ul className="details-list">{r.verifications.map((x) => (
              <li key={x.id}>
                <span className={x.independent && x.status === "active" ? "state solid" : "state dim"}>{x.independent ? v.independent : v.notIndependent}</span>{" "}
                <strong>{label(e.outcome, x.outcome)}</strong> · {x.verifier_handle ? `@${x.verifier_handle}` : "—"}{x.affiliation ? ` (${x.affiliation})` : ""} · {label(e.vstatus, x.status)} · {when(x.created_at, lang)}
                <div className="small">{x.method}</div>
                {x.independence_issues.length > 0 && <div className="small muted">{v.issues}: {x.independence_issues.map((i) => label(e.issue, i)).join(", ")}</div>}
                {x.coi_statement && <div className="small muted">COI: {x.coi_statement}</div>}
                {x.objections.map((o) => (
                  <div key={o.id} className="small notice">
                    {v.object}: {o.grounds} · {label({ ...e.decision, open: "open", withdrawn: "withdrawn" }, o.status)}{o.resolution ? ` — ${o.resolution}` : ""}
                    {o.status === "open" && <ActionForm compact endpoint={`/api/v1/rcs/objections/${o.id}/resolve`} labels={labels(t, v.resolve)} fields={[
                      { name: "decision", label: v.decision, type: "select", options: opts(e.decision) },
                      { name: "resolution", label: v.resolution, type: "text", required: true, maxLength: 4000 },
                    ]} />}
                  </div>
                ))}
                {x.verifier_id === me.id && x.status === "active" && <ActionForm compact endpoint={`/api/v1/rcs/verifications/${x.id}`} fixed={{ action: "withdraw" }} labels={labels(t, v.withdraw)} fields={[{ name: "reason", label: t.reg.reason, type: "text", required: true, maxLength: 1000 }]} />}
                {x.verifier_id !== me.id && x.status === "active" && <details className="rcs-more"><summary>{v.object}</summary>
                  <ActionForm endpoint={`/api/v1/rcs/verifications/${x.id}/objections`} labels={labels(t, v.object)} fields={[{ name: "grounds", label: v.grounds, type: "textarea", required: true, maxLength: 4000 }]} />
                </details>}
              </li>))}</ul>
            {r.status === "open" && <details className="rcs-more"><summary>{mine ? v.corrects : v.verify}</summary>
              <ActionForm endpoint={`/api/v1/rcs/requests/${r.id}/verifications`} fixed={mine ? { correctsId: mine.id } : undefined} labels={labels(t, mine ? v.corrects : v.verify)} fields={[
                { name: "outcome", label: v.outcome, type: "select", options: opts(e.outcome) },
                { name: "method", label: v.method, type: "textarea", required: true, maxLength: 4000 },
                { name: "coiDeclared", label: v.coi, type: "checkbox" },
                { name: "coiStatement", label: v.coiStatement, type: "text", maxLength: 1000 },
              ]} />
            </details>}
          </section>
        );
      })}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/verification">) {
  return <Suspense fallback={<p className="muted">…</p>}><Verification params={params} /></Suspense>;
}
