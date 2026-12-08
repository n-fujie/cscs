import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { PoNav } from "@/components/protection/po-nav";
import { poDict, poLabels } from "@/lib/protection/i18n";
import { caseDetail } from "@/lib/protection/store";
import { BRIDGES, CANDIDATES, CANDIDATE_STATE, EVIDENCE_STATUS, GROUNDS, LOSSES, MS_LEVELS, NEVER_RESTRICTABLE, PROFILE, PROFILE_STATUS, PROHIBITED_GROUNDS, RESTRICTABLE, REVIEW_MAX_DAYS, WINDOWS } from "@/lib/protection/core";
import { ApiError } from "@/lib/http";

const plusDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const day = (d: unknown) => (d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : d ? String(d).slice(0, 10) : "—");

async function Detail({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  await memberPage(lang);
  const d = poDict(lang);
  const L = (submit?: string) => poLabels(labels(t), d, submit);
  let x: Awaited<ReturnType<typeof caseDetail>>;
  try { x = await caseDetail(id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
  const c = x.case;
  const evOpts: [string, string][] = [["", d.noEvidenceRef], ...x.evidence.map((e) => [e.id, `${e.ms} · ${e.time_window} · ${label(d.status_, e.status)} · ${String(e.claim).slice(0, 40)}`] as [string, string])];
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/protection`}>← {d.back}</Link></p>
      <h1>{c.code} <span className="muted small">{label(d.dk_, c.data_kind)}</span></h1>
      <PoNav lang={lang} d={d} active={null} />

      <section className="card">
        <h2>{d.caseContract}</h2>
        <table className="small"><tbody>
          <tr><th>{d.operation}</th><td>{c.operation}</td></tr>
          <tr><th>{d.endpoint}</th><td>{c.endpoint}</td></tr>
          <tr><th>{d.boundary}</th><td>{c.boundary}</td></tr>
          <tr><th>{d.horizon}</th><td>{c.horizon}</td></tr>
          <tr><th>{d.ruleVersion}</th><td>{c.rule_version}</td></tr>
        </tbody></table>
      </section>

      <section className="card">
        <h2>{d.evidence}</h2>
        <p className="small muted">{d.evidenceNote}</p>
        {x.evidence.length === 0 ? <p className="small muted">{d.none}</p> : (
          <table className="small">
            <thead><tr><th>{d.ms}</th><th>{d.window}</th><th>{d.bridge}</th><th>{d.status}</th><th>{d.claim}</th><th>{d.source}</th><th>{d.fiveS}</th><th>{d.clocks3}</th><th>{d.losses}</th></tr></thead>
            <tbody>{x.evidence.map((e) => (
              <tr key={e.id}>
                <td>{e.ms}</td><td>{e.time_window}</td><td>{label(d.bridge_, e.bridge)}</td><td>{label(d.status_, e.status)}</td><td>{e.claim}</td><td>{e.source ?? "—"}</td>
                <td>{[["sScale", e.s_scale], ["sSize", e.s_size], ["sSpeed", e.s_speed], ["sStructure", e.s_structure], ["sSensitivity", e.s_sensitivity]].filter(([, v]) => v).map(([k, v]) => `${d[k as "sScale"]}: ${v}`).join(" · ") || "—"}</td>
                <td>{d.occurredAt} {when(e.occurred_at, lang)}<br />{d.acquiredAt} {when(e.acquired_at, lang)}<br />{d.verifiedAt} {when(e.verified_at, lang)}</td>
                <td>{(e.losses as string[]).map((l) => label(d.loss_, l)).join(", ") || "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
        <ActionForm endpoint={`/api/v1/protection/cases/${id}/evidence`} labels={L(d.addEvidence)} title={d.addEvidence} fields={[
          { name: "ms", label: d.ms, type: "select", options: MS_LEVELS.map((m) => [m, `${m} ${d.ms_[m]}`] as [string, string]) },
          { name: "window", label: d.window, type: "select", options: WINDOWS.map((w) => [w, d.win_[w]] as [string, string]) },
          { name: "bridge", label: d.bridge, type: "select", options: BRIDGES.map((b) => [b, d.bridge_[b]] as [string, string]) },
          { name: "status", label: d.status, type: "select", options: EVIDENCE_STATUS.map((s) => [s, d.status_[s]] as [string, string]), defaultValue: "unresolved" },
          { name: "claim", label: d.claim, type: "textarea", required: true }, { name: "source", label: d.source, type: "text" }, { name: "addressDomain", label: d.addressDomain, type: "text" },
          { name: "sScale", label: `${d.fiveS}: ${d.sScale}`, type: "text" }, { name: "sSize", label: `${d.fiveS}: ${d.sSize}`, type: "text" }, { name: "sSpeed", label: `${d.fiveS}: ${d.sSpeed}`, type: "text" },
          { name: "sStructure", label: `${d.fiveS}: ${d.sStructure}`, type: "text" }, { name: "sSensitivity", label: `${d.fiveS}: ${d.sSensitivity}`, type: "text" },
          { name: "occurredAt", label: d.occurredAt, type: "datetime" }, { name: "acquiredAt", label: d.acquiredAt, type: "datetime" }, { name: "verifiedAt", label: d.verifiedAt, type: "datetime" },
          { name: "losses", label: d.losses, type: "multi", options: LOSSES.map((l) => [l, d.loss_[l]] as [string, string]) },
        ]} />
      </section>

      <section className="card">
        <h2>{d.candidates}</h2>
        <p className="small muted">{d.candCaseNote}</p>
        <table className="small">
          <thead><tr><th>{d.candidate}</th><th>{d.state}</th><th>{d.evidenceRef}</th><th>{d.note}</th></tr></thead>
          <tbody>{x.candidates.map((k) => (
            <tr key={k.candidate}>
              <th>{k.candidate} {d.cand_[k.candidate]}</th>
              <td>{k.latest ? label(d.state_, k.latest.state) : <span className="muted">{d.notDescribed}</span>}</td>
              <td>{k.latest?.ms ? `${k.latest.ms} · ${k.latest.time_window}` : "—"}</td><td>{k.latest?.note ?? ""}</td>
            </tr>
          ))}</tbody>
        </table>
        <ActionForm endpoint={`/api/v1/protection/cases/${id}/candidates`} labels={L(d.describe)} title={d.describe} fields={[
          { name: "candidate", label: d.candidate, type: "select", options: CANDIDATES.map((k) => [k, `${k} ${d.cand_[k]}`] as [string, string]) },
          { name: "state", label: d.state, type: "select", options: CANDIDATE_STATE.map((s) => [s, d.state_[s]] as [string, string]), defaultValue: "unresolved" },
          { name: "evidenceId", label: d.evidenceRef, type: "select", options: evOpts }, { name: "note", label: d.note, type: "text" },
        ]} />
      </section>

      <section className="card">
        <h2>{d.profile}</h2>
        <p className="small muted">{d.profileNote}</p>
        <table className="small">
          <tbody>{x.profile.map((p) => (
            <tr key={p.dimension}><th>{p.dimension} {d.prof_[p.dimension]}</th>
              <td>{p.entries.length === 0 ? "—" : p.entries.map((e) => `${e.bearer}: ${label(d.pstatus_, e.status)}${e.evidence ? ` (${e.evidence})` : ""}`).join(" · ")}</td></tr>
          ))}</tbody>
        </table>
        <ActionForm endpoint={`/api/v1/protection/cases/${id}/profile`} labels={L(d.addProfile)} title={d.addProfile} fields={[
          { name: "dimension", label: d.dimension, type: "select", options: PROFILE.map((k) => [k, `${k} ${d.prof_[k]}`] as [string, string]) },
          { name: "bearer", label: d.bearer, type: "text", required: true },
          { name: "status", label: d.status, type: "select", options: PROFILE_STATUS.map((s) => [s, d.pstatus_[s]] as [string, string]), defaultValue: "unresolved" },
          { name: "evidence", label: d.profileEvidence, type: "textarea" },
        ]} />
      </section>

      <section className="card">
        <h2>{d.restrictions}</h2>
        <p className="small muted">{d.restrictNote}</p>
        {x.restrictions.map((r) => {
          const k = r.clocks;
          return (
            <div key={r.id} className="card small">
              <p><strong>{r.channel}</strong> · {label(d.scope_, r.scope)} · {label(d.ground_, r.ground)} · {d.decided} {day(r.decided_on)}{r.lifted_at ? ` · ${d.lifted} ${when(r.lifted_at, lang)}` : ""}</p>
              <p>{d.restrictionEvidence}: {r.evidence}</p>
              <p>{d.authority}: {r.authority}{r.decided_office ? ` · ${d.decidedOffice}: ${r.decided_office}` : ""}{r.concerns_office ? ` · ${d.concernsOffice}: ${r.concerns_office}` : ""}</p>
              <p>{d.alternativeRoute}: {r.alternative_route}{r.victim_safety ? ` · ${d.victimSafety}: ${r.victim_safety}` : ""}</p>
              <h3>{d.clocksTitle}</h3>
              <table className="small"><tbody>
                <tr><th>{d.historical}</th><td>{label(d.hist_, k.historical)}</td></tr>
                <tr><th>{d.protective}</th><td>{label(d.prot_, k.protective)} · {d.warrant}: {label(d.warrant_, k.protectiveWarrant)}{k.reviewDue ? ` · ${d.reviewDueLabel} ${k.reviewDue}` : ""}{k.overdue ? <strong> · {d.overdue}</strong> : null}</td></tr>
                <tr><th>{d.restoration}</th><td>{label(d.rest_, k.restoration)}{k.substituteAdequacy ? ` (${label(d.adequacy_, k.substituteAdequacy)})` : ""}</td></tr>
                {k.unknowns > 0 && <tr><th>{d.unknownsLabel}</th><td>{k.unknowns}</td></tr>}
              </tbody></table>
              {k.escalate && <p className="notice small" role="note">{d.escalate}</p>}
              {k.notes.length > 0 && <ul>{k.notes.map((n) => <li key={n}>{d.cnote_[n as keyof typeof d.cnote_] ?? n}</li>)}</ul>}
              {(r.reviews.length > 0 || r.findings.length > 0 || r.deliveries.length > 0) && (
                <ul>
                  {r.reviews.map((v) => <li key={v.id}>{d.reviews}: {when(v.created_at, lang)} · {label(d.outcome_, v.outcome)}{v.reviewer_office ? ` · ${v.reviewer_office}` : ""}{v.reason ? ` · ${v.reason}` : ""}{v.next_review_due ? ` · ${d.reviewDueLabel} ${day(v.next_review_due)}` : ""}</li>)}
                  {r.findings.map((f) => <li key={f.id}>{d.findings}: {when(f.created_at, lang)} · {label(d.hist_, f.status)}{f.evidence ? ` · ${f.evidence}` : ""}</li>)}
                  {r.deliveries.map((v) => <li key={v.id}>{d.deliveries}: {when(v.created_at, lang)} · {label(d.kind_, v.kind)} · {label(d.adequacy_, v.adequacy)} · {v.evidence}</li>)}
                </ul>
              )}
              {!r.lifted_at && <ActionForm endpoint={`/api/v1/protection/restrictions/${r.id}/reviews`} labels={L(d.review)} title={d.review} fields={[
                { name: "outcome", label: d.outcome, type: "select", options: opts(d.outcome_) }, { name: "reviewerOffice", label: d.reviewerOffice, type: "text" },
                { name: "reason", label: d.reason, type: "textarea" }, { name: "nextReviewDue", label: d.nextReviewDue, type: "text", placeholder: plusDays(REVIEW_MAX_DAYS) },
              ]} />}
              {!r.lifted_at && <p className="small muted">{d.reviewNote}</p>}
              <ActionForm endpoint={`/api/v1/protection/restrictions/${r.id}/findings`} labels={L(d.finding)} title={d.finding} compact fields={[
                { name: "status", label: d.findingStatus, type: "select", options: [["unresolved", d.hist_.unresolved], ["supported", d.hist_.supported], ["contradicted", d.hist_.contradicted]] },
                { name: "evidence", label: d.profileEvidence, type: "text" },
              ]} />
              <ActionForm endpoint={`/api/v1/protection/restrictions/${r.id}/deliveries`} labels={L(d.delivery)} title={d.delivery} compact fields={[
                { name: "kind", label: d.kind, type: "select", options: opts(d.kind_) }, { name: "adequacy", label: d.adequacy, type: "select", options: opts(d.adequacy_) },
                { name: "evidence", label: d.deliveryEvidence, type: "text", required: true },
              ]} />
            </div>
          );
        })}
        <ActionForm endpoint={`/api/v1/protection/cases/${id}/restrictions`} labels={L(d.restrict)} title={d.restrict} fields={[
          { name: "channel", label: d.channel, type: "text", required: true, placeholder: "channel-7" },
          { name: "scope", label: d.scope, type: "select", options: [...RESTRICTABLE, ...NEVER_RESTRICTABLE].map((s) => [s, d.scope_[s]] as [string, string]) },
          { name: "ground", label: d.ground, type: "select", options: [...GROUNDS, ...PROHIBITED_GROUNDS].map((g) => [g, d.ground_[g]] as [string, string]) },
          { name: "evidence", label: d.restrictionEvidence, type: "textarea" }, { name: "authority", label: d.authority, type: "text" },
          { name: "decidedOffice", label: d.decidedOffice, type: "text" }, { name: "concernsOffice", label: d.concernsOffice, type: "text" },
          { name: "alternativeRoute", label: d.alternativeRoute, type: "textarea" }, { name: "victimSafety", label: d.victimSafety, type: "textarea" },
          { name: "reviewDue", label: d.reviewDue, type: "text", required: true, defaultValue: plusDays(REVIEW_MAX_DAYS) },
        ]} />
        {x.refusals.length > 0 && <>
          <h3>{d.refusals}</h3>
          <p className="small muted">{d.refusalsNote}</p>
          <ul className="small">{x.refusals.map((f) => <li key={f.id}>{when(f.created_at, lang)} · {label(d.scope_, f.attempted_scope)} · {label(d.ground_, f.attempted_ground)} · {(f.codes as string[]).map((c) => d.err_[c as keyof typeof d.err_] ?? c).join(" ")}</li>)}</ul>
        </>}
      </section>

      <section className="card">
        <h2>{d.obligations}</h2>
        <p className="small muted">{d.obligationsNote}</p>
        {x.obligations.length > 0 && (
          <table className="small">
            <thead><tr><th>{d.bearer}</th><th>{d.description}</th><th>{d.dueOn}</th><th>{d.status}</th><th></th></tr></thead>
            <tbody>{x.obligations.map((o) => (
              <tr key={o.id}>
                <td>{o.bearer}</td><td>{o.description}</td><td>{day(o.due_on)}</td>
                <td>{label(d.obl_, o.state)}{o.fulfilled_on ? ` · ${day(o.fulfilled_on)} · ${o.fulfilment_evidence}` : ""}</td>
                <td>{!o.fulfilled_on && <ActionForm endpoint={`/api/v1/protection/obligations/${o.id}/fulfil`} labels={L(d.fulfil)} compact fields={[
                  { name: "fulfilledOn", label: d.fulfilledOn, type: "text", required: true, defaultValue: plusDays(0) }, { name: "evidence", label: d.fulfilmentEvidence, type: "text", required: true },
                ]} />}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
        <ActionForm endpoint={`/api/v1/protection/cases/${id}/obligations`} labels={L(d.addObligation)} title={d.addObligation} fields={[
          { name: "bearer", label: d.bearer, type: "text", required: true }, { name: "description", label: d.description, type: "textarea", required: true },
          { name: "dueOn", label: d.dueOn, type: "text", required: true, defaultValue: plusDays(30) },
        ]} />
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Detail params={params} /></Suspense>;
}
