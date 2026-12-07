import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { listOpportunities, participationHistory, listGuarantees } from "@/lib/rcs/opportunity";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";

const ACTIONS: Record<string, string[]> = {
  reserved: ["activate", "pause", "decline", "leave"], active: ["pause", "leave"], paused: ["resume", "leave"],
  pause_lapsed: ["resume", "leave"], reservation_lapsed: ["leave"],
};
const CAN_JOIN = new Set(["left", "declined", "expired", "reservation_lapsed"]);

async function Opportunities({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const p = p2Dict(lang).opp;
  const [os, hist, gs] = await Promise.all([listOpportunities(me.id), participationHistory(me.id), listGuarantees(me.id)]);
  const myGuarantees = gs.filter((g) => g.beneficiary_id === me.id && (g.state === "effective" || g.state === "needs_replacement"));
  const L = labels(t);
  return (
    <>
      <h1>{p.title}</h1>
      <p className="notice small">{p.intro}</p>
      {os.length === 0 && <p className="muted">{p.none}</p>}
      {os.map((o) => {
        const paths = (["eligibility", ...(o.accepts_guarantee ? ["guarantee"] : []), ...(o.accepts_assistance ? ["assistance"] : [])]).map((k) => [k, label(p.path_, k)] as [string, string]);
        const eff = o.mine?.effective;
        return (
          <section key={o.id} className="card">
            <div className="spread"><strong>{o.title}</strong>
              <span className="row"><span className="state dim">{label(p.kind_, o.kind)}</span><span className={o.status === "open" ? "state solid" : "state warn"}>{label(p.ostatus_, o.status)}</span></span>
            </div>
            <p>{o.description}</p>
            <p className="small muted">{p.provider}: {o.provider_handle ? `@${o.provider_handle}` : "—"} · {p.closes}: {when(o.closes_at, lang)}{o.access_conditions && <> · {p.conditions}: {o.access_conditions}</>}</p>
            <div className="grid grid-2">
              <div><h3 className="small">{p.formal}</h3>
                <p><span className={o.formal.eligible ? "state solid" : "state warn"}>{o.formal.eligible ? p.eligible : p.unmet}</span></p>
                {o.required_states.length > 0 && <p className="small muted">{p.required}: {o.required_states.map((d: string) => label(t.enums.dimension, d)).join(", ")}</p>}
                {o.formal.unmet.length > 0 && <p className="small">{p.unmet}: {o.formal.unmet.map((d) => label(t.enums.dimension, d)).join(", ")}</p>}
              </div>
              <div><h3 className="small">{p.actual}</h3>
                <p><span className={o.actual.available ? "state solid" : "state warn"}>{o.actual.available ? p.available : p.unavailable}</span> <span className="small muted">{o.actual.placesLeft}/{o.capacity} {p.places}</span></p>
                {o.actual.reasons.length > 0 && <p className="small">{o.actual.reasons.map((r) => p.reason_[r] ?? r).join(" · ")}</p>}
              </div>
            </div>
            {o.mine && (
              <div className="rcs-sub">
                <p className="small"><strong>{p.mine}:</strong> {label(p.pstatus_, eff)} · {p.path}: {label(p.path_, o.mine.path)}{o.mine.hold_until && <> · {when(o.mine.hold_until, lang)}</>}</p>
                <div className="row">{(ACTIONS[eff ?? ""] ?? []).map((a) => <ActionButton key={a} endpoint={`/api/v1/rcs/participations/${o.mine!.id}`} body={{ action: a }} label={label(p.pact, a)} labels={L} />)}</div>
              </div>
            )}
            {(!o.mine || CAN_JOIN.has(eff ?? "")) && (
              <ActionForm compact endpoint={`/api/v1/rcs/opportunities/${o.id}/join`} labels={labels(t, o.mine ? p.pact.rejoin : p.join)} fields={[
                { name: "path", label: p.path, type: "select", options: paths },
                ...(o.accepts_guarantee && myGuarantees.length ? [{ name: "guaranteeId", label: p.guarantee, type: "select" as const, options: [["", "—"] as [string, string], ...myGuarantees.map((g) => [g.id, `${g.purpose.slice(0, 40)} (${g.id.slice(0, 8)})`] as [string, string])] }] : []),
                ...(o.accepts_assistance ? [{ name: "assistantHandle", label: p.assistant, type: "text" as const, maxLength: 40 }] : []),
              ]} />
            )}
            {o.participants && (
              <details className="rcs-more"><summary>{p.participants} ({o.participants.length})</summary>
                <ul className="small">{o.participants.map((x, i) => <li key={i}>@{x.handle} · {label(p.path_, x.path)} · {label(p.pstatus_, x.status)}</li>)}</ul>
                <div className="row">{(["pause", "reopen", "close"] as const).map((a) => <ActionButton key={a} endpoint={`/api/v1/rcs/opportunities/${o.id}`} body={{ action: a }} label={p.act[a]} labels={L} />)}</div>
              </details>
            )}
          </section>
        );
      })}
      <h2>{p.history}</h2>
      {hist.length === 0 ? <p className="muted">{p.none}</p> : (
        <div className="table-wrap"><table className="table"><tbody>
          {(hist as { id: string; title: string; path: string; status: string; events: { from: string | null; to: string; at: string }[] }[]).map((h) => (
            <tr key={h.id}><td>{h.title}</td><td>{label(p.path_, h.path)}</td><td className="small">{h.events.map((e) => `${e.from ? label(p.pstatus_, e.from) + " → " : ""}${label(p.pstatus_, e.to)} (${when(e.at, lang)})`).join(" · ")}</td></tr>
          ))}
        </tbody></table></div>
      )}
      <ActionForm endpoint="/api/v1/rcs/opportunities" labels={labels(t, p.create)} title={p.create} fields={[
        { name: "kind", label: p.kind, type: "select", options: opts(p.kind_) },
        { name: "title", label: p.oTitle, type: "text", required: true, maxLength: 200 },
        { name: "description", label: p.description, type: "textarea", required: true, maxLength: 4000 },
        { name: "capacity", label: p.capacity, type: "number", required: true, min: 1, max: 1000, defaultValue: "3" },
        { name: "requiredStates", label: p.required, type: "multi", options: opts(t.enums.dimension) },
        { name: "acceptsGuarantee", label: p.acceptsGuarantee, type: "checkbox", defaultValue: true },
        { name: "acceptsAssistance", label: p.acceptsAssistance, type: "checkbox", defaultValue: true },
        { name: "accessConditions", label: p.conditions, type: "textarea", maxLength: 2000 },
        { name: "closesAt", label: p.closes, type: "datetime", required: true },
      ]} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/opportunities">) {
  return <Suspense fallback={<p className="muted">…</p>}><Opportunities params={params} /></Suspense>;
}
