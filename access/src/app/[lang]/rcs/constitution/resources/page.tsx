import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";
import { CxNav } from "@/components/constitution/cx-nav";
import { cxDict } from "@/lib/constitution/i18n";
import { listInstitutions, listResources } from "@/lib/constitution/store";

async function Resources({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = cxDict(lang);
  const [rs, insts] = await Promise.all([listResources(), listInstitutions()]);
  return (
    <>
      <h1>{d.nav.resources}</h1>
      <CxNav lang={lang} d={d} active="resources" />
      <p>{d.resIntro}</p>
      {rs.length === 0 && <p className="muted">{d.none}</p>}
      {rs.map((r) => (
        <section key={r.id} className="card">
          <h2>{r.name} <span className="small muted">{r.code}</span></h2>
          <p className="small">{label(d.rkind_, r.kind)} · {r.unit} · {r.institution} ({label(d.istat_, r.institution_status)}) · <code>{r.physical_ref}</code> · {r.data_kind}</p>
          <ul className="small">{r.certificates.map((c) => (
            <li key={c.id}>{when(c.period_start, lang)} – {when(c.period_end, lang)}: {Number(c.committed)} / {Number(c.available)} {d.committed}{c.stale && <> · <span className="state warn">{d.stale}</span></>} · {c.verified_by}</li>
          ))}</ul>
          {r.commitments.length > 0 && <ul className="small">{r.commitments.map((c: Record<string, any>) => (
            <li key={c.id}>{Number(c.amount)} {r.unit} · {label(d.cstat_, c.status)} · {c.purpose}
              {["proposed", "committed"].includes(c.status) && <> <ActionButton endpoint={`/api/v1/constitution/commitments/${c.id}`} body={{ action: "discharge", note: "Delivered" }} label={d.discharge} labels={labels(t)} /></>}</li>
          ))}</ul>}
          <p className="small"><strong>{d.rights}</strong>: {r.rights.length ? r.rights.map((x: Record<string, any>) => `${label(d.right_, x.right_kind)} — ${x.holder}`).join("; ") : "—"}</p>
          {r.suspensions.filter((s: Record<string, any>) => !s.lifted_at).map((s: Record<string, any>) => (
            <p key={s.id} className="small"><span className="state warn">{d.suspend}</span> {s.operation} · {s.surviving_route} · {when(s.review_by, lang)}</p>
          ))}
          <ActionForm compact endpoint={`/api/v1/constitution/resources/${r.id}/certificates`} labels={labels(t, d.certify)} title={d.certify} fields={[
            { name: "periodStart", label: d.periodStart, type: "datetime", required: true }, { name: "periodEnd", label: d.periodEnd, type: "datetime", required: true },
            { name: "available", label: d.available, type: "number", min: 0, required: true }, { name: "verifiedBy", label: d.verifiedBy, type: "text", required: true },
            { name: "method", label: d.method, type: "text", required: true }, { name: "staleAfter", label: d.staleAfter, type: "datetime", required: true },
          ]} />
          <ActionForm compact endpoint={`/api/v1/constitution/resources/${r.id}/commitments`} labels={labels(t, d.commit)} title={d.commit} fields={[
            { name: "periodStart", label: d.periodStart, type: "datetime", required: true }, { name: "amount", label: d.amount, type: "number", min: 0, required: true },
            { name: "purpose", label: d.purpose, type: "text", required: true }, { name: "opportunityRef", label: d.opportunityRef, type: "text" },
            ...(r.kind === "financial_pool" ? [{ name: "channel", label: d.execChannel, type: "text" as const, required: true }] : []),
            { name: "idempotencyKey", label: d.idempotencyKey, type: "text", required: true },
          ]} />
          <ActionForm compact endpoint={`/api/v1/constitution/resources/${r.id}/rights`} labels={labels(t, d.grant)} title={d.grant} fields={[
            { name: "right", label: d.rights, type: "select", options: opts(d.right_) }, { name: "holder", label: d.holder, type: "text", required: true },
            { name: "scope", label: d.scope, type: "text", required: true }, { name: "proposalId", label: d.proposalId, type: "text", required: true },
          ]} />
          <ActionForm compact danger endpoint={`/api/v1/constitution/resources/${r.id}/suspensions`} labels={labels(t, d.suspend)} title={d.suspend} fields={[
            { name: "operation", label: d.operation, type: "text", required: true }, { name: "unsafeEvidence", label: d.unsafeEvidence, type: "textarea", required: true },
            { name: "survivingRoute", label: d.survivingRoute, type: "textarea", required: true }, { name: "reviewInDays", label: d.reviewInDays, type: "number", min: 1, max: 14, defaultValue: "7" },
          ]} />
        </section>
      ))}
      <ActionForm endpoint="/api/v1/constitution/resources" labels={labels(t, d.addResource)} title={d.addResource} fields={[
        { name: "code", label: d.code, type: "text", required: true, placeholder: "SPEC-1" }, { name: "name", label: d.name, type: "text", required: true },
        { name: "kind", label: d.rkind, type: "select", options: opts(d.rkind_) }, { name: "unit", label: d.unit, type: "text", required: true },
        { name: "physicalRef", label: d.physicalRef, type: "text", required: true },
        { name: "institutionCode", label: d.institution, type: "select", options: insts.filter((i) => i.status === "operating").map((i) => [i.code, i.name] as [string, string]) },
      ]} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Resources params={params} /></Suspense>;
}
