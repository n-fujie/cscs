import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { CxNav } from "@/components/constitution/cx-nav";
import { cxDict, cxText } from "@/lib/constitution/i18n";
import { GATE_TEXT, GATES, REGISTER_RULES, REGISTERS, TRANSMISSIONS } from "@/lib/constitution/core";
import { gateView, listAttestations, listInstitutions, listReferences } from "@/lib/constitution/store";

async function Overview({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = cxDict(lang);
  const [insts, atts, refs, gates] = await Promise.all([listInstitutions(), listAttestations(), listReferences(), gateView("CONSTITUTION")]);
  const instOpts = insts.map((i) => [i.code, i.name] as [string, string]);
  return (
    <>
      <h1>{d.nav.overview}</h1>
      <CxNav lang={lang} d={d} active="overview" />
      <p>{d.intro}</p>
      <h2>{d.institutions}</h2>
      <ul className="details-list">{insts.map((i) => (
        <li key={i.id}><strong>{i.name}</strong> <span className="small muted">{i.code}</span> · <span className="state">{label(d.istat_, i.status)}</span>
          {i.successor_code && <> → {i.successor_code}</>}<br /><span className="small">{i.purpose}</span></li>
      ))}</ul>
      <h2>{d.registers}</h2>
      <div className="table-wrap"><table>
        <thead><tr><th>{d.register}</th><th>{d.fn}</th><th>{d.prohibited}</th></tr></thead>
        <tbody>{REGISTERS.map((r) => <tr key={r}><td>{label(d.reg_, r)}</td><td className="small">{cxText(lang, REGISTER_RULES[r].function)}</td><td className="small">{cxText(lang, REGISTER_RULES[r].prohibited)}</td></tr>)}</tbody>
      </table></div>
      <h2>{d.attestations}</h2>
      {atts.length === 0 ? <p className="muted">{d.none}</p> : (
        <ul className="details-list">{atts.map((a) => (
          <li key={a.id}><p className="small"><strong>{label(d.reg_, a.register)}</strong> · {label(d.disp_, a.disposition)} · <code>{a.subject_ref}</code> · {when(a.created_at, lang)}</p>
            <p>{a.claim}</p><p className="small muted">{a.scope} · {a.authority} · id {a.id}</p></li>
        ))}</ul>
      )}
      <ActionForm endpoint="/api/v1/constitution/attestations" labels={labels(t, d.attest)} title={d.attest} fields={[
        { name: "register", label: d.register, type: "select", options: opts(d.reg_) },
        { name: "subjectRef", label: d.subjectRef, type: "text", required: true, maxLength: 200 },
        { name: "claim", label: d.claim, type: "textarea", required: true, maxLength: 2000 },
        { name: "scope", label: d.scope, type: "text", required: true, maxLength: 1000 },
        { name: "authority", label: d.authority, type: "text", required: true, maxLength: 500 },
        { name: "disposition", label: d.disposition, type: "select", options: opts(d.disp_) },
        { name: "evidence", label: d.evidence, type: "textarea", maxLength: 4000 },
        { name: "dispositionReason", label: d.reason, type: "textarea", maxLength: 2000 },
        { name: "validUntil", label: d.validUntil, type: "datetime" },
      ]} />
      <h2>{d.references}</h2>
      <p className="small">{d.refIntro}</p>
      <ul className="small">{Object.entries(TRANSMISSIONS).map(([k, x]) => <li key={k}><strong>{label(d.kind_, k)}</strong>: {label(d.reg_, x.from)} → {label(d.reg_, x.to)} ({x.carries.join(", ")})</li>)}</ul>
      {refs.length > 0 && (
        <ul className="details-list">{refs.map((r) => (
          <li key={r.id}><p className="small"><span className={r.outcome === "refused" ? "state warn" : "state"}>{label(d.outcome_, r.outcome)}</span> · {label(d.reg_, r.from_register)} → {label(d.reg_, r.to_register)} · {r.kind} · {when(r.created_at, lang)}</p>
            <p className="small">{r.purpose}</p>{r.refusal_reason && <p className="small muted">{cxText(lang, r.refusal_reason)}</p>}</li>
        ))}</ul>
      )}
      <ActionForm endpoint="/api/v1/constitution/references" labels={labels(t, d.askRef)} title={d.askRef} fields={[
        { name: "attestationId", label: d.attestationId, type: "text", required: true },
        { name: "toRegister", label: d.toRegister, type: "select", options: opts(d.reg_) },
        { name: "kind", label: d.kind, type: "select", options: opts(d.kind_) },
        { name: "purpose", label: d.purpose, type: "text", required: true, maxLength: 1000 },
      ]} />
      <h2>{d.gates}</h2>
      <p className="small">{d.gatesIntro}</p>
      <p><span className={gates.summary.operation === "restricted_or_suspended" ? "state warn" : "state dim"}>{label(d.op_, gates.summary.operation)}</span> <span className="small muted">({gates.institution.name})</span></p>
      <div className="table-wrap"><table>
        <thead><tr><th>Gate</th><th>{d.status}</th><th>{d.helped} / {d.harmed} / {d.displaced}</th><th>{d.prohibited}</th></tr></thead>
        <tbody>{GATES.map((g) => { const s = gates.summary.gates[g]; return (
          <tr key={g}><td>{label(d.gate_, g)}<br /><span className="small muted">{cxText(lang, GATE_TEXT[g].required)}</span></td><td>{label(d.gstat_, s.status)} ({s.reports})</td><td>{s.helped ?? "—"} / {s.harmed ?? "—"} / {s.displaced ?? "—"}</td><td className="small">{cxText(lang, GATE_TEXT[g].defeating)}</td></tr>
        ); })}</tbody>
      </table></div>
      <ActionForm endpoint="/api/v1/constitution/gates" labels={labels(t, d.report)} title={d.report} fields={[
        { name: "institutionCode", label: d.institution, type: "select", options: instOpts, defaultValue: "CONSTITUTION" },
        { name: "gate", label: "Gate", type: "select", options: opts(d.gate_) },
        { name: "status", label: d.status, type: "select", options: opts(d.gstat_) },
        { name: "finding", label: d.finding, type: "textarea", required: true, maxLength: 4000 },
        { name: "uncertainty", label: d.uncertainty, type: "textarea", required: true, maxLength: 2000 },
        { name: "helped", label: d.helped, type: "number", min: 0 },
        { name: "harmed", label: d.harmed, type: "number", min: 0 },
        { name: "displaced", label: d.displaced, type: "number", min: 0 },
        { name: "evidence", label: d.evidence, type: "textarea", maxLength: 4000 },
      ]} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Overview params={params} /></Suspense>;
}
