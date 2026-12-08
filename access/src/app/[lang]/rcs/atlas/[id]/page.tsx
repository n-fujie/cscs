import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { AtNav } from "@/components/atlas/at-nav";
import { qaDict, qaLabels } from "@/lib/atlas/i18n";
import { investigationDetail } from "@/lib/atlas/store";
import { CLAIM_KINDS, EXPIRY_RIVALS, FEATURES, FEATURE_STATUS, MS_LEVELS } from "@/lib/atlas/core";
import { ApiError } from "@/lib/http";
import { MultiscaleSections } from "@/components/atlas/multiscale-sections";

const yn = (v: unknown, d: { yes: string; no: string }, u: string) => (v === true ? d.yes : v === false ? d.no : u);

async function Detail({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  await memberPage(lang);
  const d = qaDict(lang);
  const L = (submit?: string) => qaLabels(labels(t), d, submit);
  let x: Awaited<ReturnType<typeof investigationDetail>>;
  try { x = await investigationDetail(id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
  const i = x.investigation;
  const msOpts = MS_LEVELS.map((m) => [m, `${m} ${d.ms_[m]}`] as [string, string]);
  const U = d.status_.unresolved;
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/atlas`}>← {d.back}</Link></p>
      <h1>{i.code} <span className="muted small">{label(d.dk_, i.data_kind)}</span></h1>
      <AtNav lang={lang} d={d} active={null} />

      <section className="card">
        <h2>{d.contract}</h2>
        <table className="small"><tbody>
          <tr><th>{d.targetService}</th><td>{i.target_service}</td></tr>
          <tr><th>{d.technologyContrast}</th><td>{i.technology_contrast}</td></tr>
          <tr><th>{d.task}</th><td>{i.task}</td></tr>
          <tr><th>{d.intervalLabel}</th><td>{i.interval_label}</td></tr>
          <tr><th>{d.boundary}</th><td>{i.boundary}</td></tr>
          <tr><th>{d.quantumExecution}</th><td>{label(d.qe_, i.quantum_execution)}</td></tr>
        </tbody></table>
      </section>

      <section className="card">
        <h2>{d.register}</h2>
        <p className="small muted">{d.registerNote}</p>
        <table className="small">
          <thead><tr><th></th><th>{d.feature}</th><th>{d.scope}</th><th>{d.presence}</th><th>{d.retention}</th><th>{d.expiration}</th></tr></thead>
          <tbody>{x.register.rows.map((r) => (
            <tr key={r.feature}><th>{r.feature}</th><td>{d.feat_[r.feature]}</td><td>{r.scope}</td>
              <td>{label(d.status_, r.presence)}</td><td>{label(d.status_, r.retention)}</td><td>{label(d.status_, r.expiration)}</td></tr>
          ))}</tbody>
        </table>
        <ul className="small">{x.register.notes.map((n) => <li key={n}>{label(d.rnote_, n)}</li>)}</ul>
        <ActionForm endpoint={`/api/v1/atlas/investigations/${id}/claims`} labels={L(d.addClaim)} title={d.addClaim} fields={[
          { name: "feature", label: d.feature, type: "select", options: FEATURES.map((f) => [f, `${f} ${d.feat_[f]}`] as [string, string]) },
          { name: "kind", label: d.kind, type: "select", options: CLAIM_KINDS.map((k) => [k, d.kind_[k]] as [string, string]) },
          { name: "status", label: d.status, type: "select", options: FEATURE_STATUS.map((s) => [s, d.status_[s]] as [string, string]), defaultValue: "unresolved" },
          { name: "ms", label: d.ms, type: "select", options: [["", "—"], ...msOpts] },
          { name: "evidence", label: d.evidence, type: "textarea" },
          { name: "baseline", label: d.baseline, type: "text" }, { name: "perturbation", label: d.perturbation, type: "text" }, { name: "renewedObservation", label: d.renewedObservation, type: "text" },
          { name: "previousPositive", label: d.previousPositive, type: "text" }, { name: "withdrawal", label: d.withdrawal, type: "text" },
          { name: "rivalsExcluded", label: d.rivalsExcluded, type: "multi", options: EXPIRY_RIVALS.map((r) => [r, d.rival_[r]] as [string, string]) },
        ]} />
        {x.claims.length > 0 && (
          <>
            <h3>{d.claimsLog}</h3>
            <table className="small">
              <thead><tr><th>{d.feature}</th><th>{d.kind}</th><th>{d.status}</th><th>{d.ms}</th><th>{d.evidence}</th><th></th></tr></thead>
              <tbody>{x.claims.map((c) => (
                <tr key={c.id}><td>{c.feature}</td><td>{label(d.kind_, c.kind)}</td><td>{label(d.status_, c.status)}</td><td>{c.ms ?? "—"}</td>
                  <td>{c.evidence ?? "—"}{c.kind === "expiration" && (c.rivals_excluded as string[]).length ? <span className="muted"> · {(c.rivals_excluded as string[]).map((r) => label(d.rival_, r)).join(", ")}</span> : null}</td>
                  <td className="muted">{when(c.created_at, lang)}</td></tr>
              ))}</tbody>
            </table>
          </>
        )}
      </section>

      <section className="card">
        <h2>{d.deps}</h2>
        <p className="small muted">{d.depsNote}</p>
        <table className="small">
          <thead><tr><th>{d.ms}</th><th></th><th></th></tr></thead>
          <tbody>{x.atlas.map((a) => (
            <tr key={a.ms}><th>{a.ms}</th><td>{d.ms_[a.ms as keyof typeof d.ms_]}</td><td>{label(d.reading_, a.reading)}{a.hypothetical ? <span className="muted"> ({d.hypothetical})</span> : null}</td></tr>
          ))}</tbody>
        </table>
        {x.dependencies.length > 0 && (
          <table className="small">
            <thead><tr><th>{d.ms}</th><th>{d.description}</th><th>{d.accessible}</th><th>{d.contractual}</th><th>{d.physicalNecessity}</th><th>{d.replaceable}</th><th>{d.sharedRoot}</th><th>{d.validUntil}</th><th>{d.evidenceQuality}</th></tr></thead>
            <tbody>{x.dependencies.map((r) => (
              <tr key={r.id}><td>{r.ms}</td><td>{r.description}</td><td>{yn(r.accessible, d, U)}</td><td>{yn(r.contractual, d, U)}</td><td>{yn(r.physical_necessity, d, U)}</td>
                <td>{label(d.replaceable_, r.replaceable)}</td><td>{yn(r.shared_root, d, U)}</td><td>{r.valid_until ?? "—"}</td><td>{label(d.eq_, r.evidence_quality)}</td></tr>
            ))}</tbody>
          </table>
        )}
        <ActionForm endpoint={`/api/v1/atlas/investigations/${id}/dependencies`} labels={L(d.addDependency)} title={d.addDependency} fields={[
          { name: "ms", label: d.ms, type: "select", options: msOpts },
          { name: "description", label: d.description, type: "textarea", required: true },
          { name: "accessible", label: d.accessible, type: "checkbox", defaultValue: true },
          { name: "contractual", label: d.contractual, type: "select", options: opts(d.yn_) },
          { name: "physicalNecessity", label: d.physicalNecessity, type: "select", options: opts(d.yn_) },
          { name: "replaceable", label: d.replaceable, type: "select", options: opts(d.replaceable_), defaultValue: "unresolved" },
          { name: "sharedRoot", label: d.sharedRoot, type: "checkbox" },
          { name: "validUntil", label: d.validUntil, type: "text" },
          { name: "evidenceQuality", label: d.evidenceQuality, type: "select", options: opts(d.eq_), defaultValue: "unresolved" },
          { name: "evidence", label: d.evidence, type: "textarea" },
        ]} />
      </section>

      <MultiscaleSections lang={lang} id={id} L={L} relations={x.relations} chain={x.chain} runs={x.substrateRuns} substrates={x.substrates} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Detail params={params} /></Suspense>;
}
