import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";
import { CxNav } from "@/components/constitution/cx-nav";
import { cxDict, cxText } from "@/lib/constitution/i18n";
import { RETENTION_CRITERIA } from "@/lib/constitution/core";
import { creditorClass, expiryDetail, listExpiryCases, listInstitutions, listMandates } from "@/lib/constitution/store";

async function Expiry({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const d = cxDict(lang);
  const [cases, insts, mandates, cc] = await Promise.all([listExpiryCases(), listInstitutions(), listMandates(), creditorClass()]);
  const details = await Promise.all(cases.map((c) => expiryDetail(c.id)));
  const instOpts = insts.filter((i) => i.status === "operating").map((i) => [i.code, i.name] as [string, string]);
  const L = labels(t);
  return (
    <>
      <h1>{d.nav.expiry}</h1>
      <CxNav lang={lang} d={d} active="expiry" />
      <p>{d.expIntro}</p>
      {details.map((c) => {
        const ep = `/api/v1/constitution/expiry/${c.id}`;
        const open = ["proposed", "transition", "run_off"].includes(c.status);
        return (
          <section key={c.id} className="card">
            <h2>{c.institution_name} · {label(d.ekind_, c.kind)} · <span className="state">{label(d.estat_, c.status)}</span></h2>
            <p>{c.reason}</p>
            <p className="small">{c.successor_code ?? c.successor_description ?? "—"} · {d.objectionDays}: {when(c.objection_until, lang)}{c.proposal_title && <> · {c.proposal_title} ({c.proposal_status})</>}</p>
            {open && <p className="small"><strong>{d.blockers}</strong>: {c.readiness.blockers.length ? c.readiness.blockers.join(", ") : "—"}{c.readiness.next && <> · <strong>{d.next}</strong>: {label(d.estat_, c.readiness.next)} <ActionButton endpoint={ep} body={{ action: "advance" }} label={d.advance} labels={L} /></>}</p>}
            <h3>{d.criteria}</h3>
            <ul className="small">{RETENTION_CRITERIA.map((k) => <li key={k}>{label(d.crit_, k)}: {c.criteria?.[k]?.how ?? "—"}</li>)}</ul>
            <h3>{d.obligations}</h3>
            <ul className="small">{c.obligations.map((o: Record<string, any>) => <li key={o.id}>{o.kind} · {o.description} · {o.holder} · {o.status}{o.resolution && <> — {o.resolution}</>}</li>)}</ul>
            <h3>{d.objections}</h3>
            <ul className="small">{c.objections.map((o: Record<string, any>) => <li key={o.id}>{o.author ?? "—"}: {o.grounds} · {o.status}{o.resolution && <> — {o.resolution} ({o.resolved_by})</>}</li>)}</ul>
            <h3>{d.retention}</h3>
            <ul className="small">{c.retention.map((r: Record<string, any>) => <li key={r.id}>{r.record_class} · {r.permission_basis} · {r.custodian} · {when(r.retain_until, lang)}</li>)}</ul>
            <h3>{d.recourse}</h3>
            <ul className="small">{c.recourseTests.map((r: Record<string, any>) => <li key={r.id}>{r.phase} · {r.channel} · {r.worked ? "✓" : "✗"} · {r.tested_by} · {r.note}</li>)}</ul>
            <ActionForm compact endpoint={ep} fixed={{ action: "object" }} labels={labels(t, d.object)} title={d.object} fields={[{ name: "grounds", label: d.grounds, type: "textarea", required: true }]} />
            {open && <>
              {c.status === "proposed" && <ActionForm compact endpoint={ep} fixed={{ action: "criteria" }} nest={{ criteria: [...RETENTION_CRITERIA] }} labels={labels(t, d.criteria)} title={d.criteria}
                fields={RETENTION_CRITERIA.map((k) => ({ name: k, label: label(d.crit_, k), type: "text" as const, defaultValue: c.criteria?.[k]?.how ?? "" }))} />}
              {c.status === "proposed" && <ActionForm compact endpoint={ep} fixed={{ action: "link_proposal" }} labels={labels(t, d.linkProposal)} title={d.linkProposal} fields={[{ name: "proposalId", label: d.proposalId, type: "text", required: true }]} />}
              <ActionForm compact endpoint={ep} fixed={{ action: "obligation" }} labels={labels(t, d.addObligation)} title={d.addObligation} fields={[
                { name: "kind", label: d.obkind, type: "select", options: ["guarantee", "reservation", "appeal", "record_custody", "service", "research_claim", "other"].map((k) => [k, k] as [string, string]) },
                { name: "description", label: d.description, type: "text", required: true }, { name: "holder", label: d.holder, type: "text", required: true },
              ]} />
              {!c.obligations_declared && <ActionButton endpoint={ep} body={{ action: "declare_obligations" }} label={d.declare} labels={L} />}
              <ActionForm compact endpoint={ep} fixed={{ action: "runoff" }} labels={labels(t, d.runoff)} title={d.runoff} fields={[{ name: "funding", label: d.funding, type: "text", required: true }, { name: "until", label: d.until, type: "datetime", required: true }]} />
              <ActionForm compact endpoint={ep} fixed={{ action: "retention" }} labels={labels(t, d.retain)} title={d.retain} fields={[
                { name: "recordClass", label: d.recordClass, type: "text", required: true }, { name: "permissionBasis", label: d.permissionBasis, type: "text", required: true },
                { name: "custodian", label: d.custodian, type: "text", required: true }, { name: "retainUntil", label: d.retainUntil, type: "datetime", required: true },
              ]} />
              {c.created_by !== me.id && <ActionForm compact endpoint={ep} fixed={{ action: "recourse_test" }} labels={labels(t, d.test)} title={d.test} fields={[
                { name: "phase", label: d.phase, type: "select", options: [["before", "before"], ["during", "during"], ["after", "after"]] },
                { name: "channel", label: d.channel, type: "text", required: true }, { name: "worked", label: d.worked, type: "checkbox" }, { name: "note", label: d.note, type: "text", required: true },
              ]} />}
            </>}
          </section>
        );
      })}
      <ActionForm endpoint="/api/v1/constitution/expiry" labels={labels(t, d.openCase)} title={d.openCase} fields={[
        { name: "institutionCode", label: d.institution, type: "select", options: instOpts }, { name: "kind", label: d.ekind, type: "select", options: opts(d.ekind_) },
        { name: "successorCode", label: d.successorCode, type: "text" }, { name: "successorDescription", label: d.successorDescription, type: "textarea" },
        { name: "reason", label: d.reason, type: "textarea", required: true }, { name: "objectionDays", label: d.objectionDays, type: "number", min: 14, max: 180, defaultValue: "30" },
      ]} />
      <h2>{d.mandates}</h2>
      <p className="small">{d.mandIntro}</p>
      <ul className="details-list">{mandates.map((m) => (
        <li key={m.id}><strong>{m.holder}</strong> · {label(d.func_, m.function)} · {m.institution} · {when(m.starts_at, lang)} – {when(m.ends_at, lang)}{!m.active && <> · {m.ended_reason ?? "ended"}</>}
          <br /><span className="small">{m.scope}</span>
          {m.active && m.holder === me.handle && <> <ActionButton endpoint={`/api/v1/constitution/mandates/${m.id}`} body={{ action: "resign", reason: "Stepped down" }} label={d.resign} labels={L} /></>}</li>
      ))}</ul>
      <ActionForm endpoint="/api/v1/constitution/mandates" labels={labels(t, d.grantMandate)} title={d.grantMandate} fields={[
        { name: "proposalId", label: d.proposalId, type: "text", required: true }, { name: "holderHandle", label: d.holderHandle, type: "text", required: true },
        { name: "function", label: d.function, type: "select", options: opts(d.func_) }, { name: "scope", label: d.scope, type: "text", required: true },
        { name: "institutionCode", label: d.institution, type: "select", options: instOpts }, { name: "days", label: d.days, type: "number", min: 1, max: 365, defaultValue: "180" },
      ]} />
      <h3>{d.creditor}</h3>
      <ul className="small">
        <li>pledgers: {cc.pledgers} · mandate holders: {cc.mandateHolders} · active mandates: {cc.totalActiveMandates}</li>
        <li>share held by top tenth of pledgers: {(cc.shareOfMandatesHeldByTopTenthOfPledgers * 100).toFixed(0)}% · largest share held by one member: {(cc.largestShareHeldByOneMember * 100).toFixed(0)}%</li>
      </ul>
      <ul className="small muted">{cc.notes.map((n) => <li key={n}>{cxText(lang, n)}</li>)}</ul>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Expiry params={params} /></Suspense>;
}
