import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { irosDict } from "@/lib/iros/i18n";
import { listAgents, listProtections, listSuccessions } from "@/lib/iros/store";

async function Iros({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = irosDict(lang);
  const [agents, successions, protections] = await Promise.all([listAgents(), listSuccessions(), listProtections()]);
  return (
    <>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      <p className="notice small">{d.limits}</p>
      <section className="card">
        <h2>{d.successions}</h2>
        {successions.length === 0 ? <p className="muted">{d.none}</p> : <ul>{successions.map((s: Record<string, any>) => (
          <li key={s.id}><Link href={`/${lang}/rcs/iros/${s.id}`}><strong>{s.code}</strong></Link> · {label(d.skind_, s.kind)} · {s.predecessor} → {s.successor}
            {s.predecessor_evaluator && <> · {s.predecessor_evaluator} → {s.successor_evaluator}</>} · <span className="state">{label(d.status_, s.status)}</span></li>
        ))}</ul>}
        <ActionForm endpoint="/api/v1/iros/successions" labels={labels(t, d.newSuccession)} title={d.newSuccession} fields={[
          { name: "code", label: d.code, type: "text", required: true }, { name: "kind", label: d.kind, type: "select", options: opts(d.skind_) },
          { name: "predecessor", label: d.predecessor, type: "text", required: true }, { name: "successor", label: d.successor, type: "text", required: true },
          { name: "predecessorEvaluator", label: d.predecessorEvaluator, type: "text" }, { name: "successorEvaluator", label: d.successorEvaluator, type: "text" },
          { name: "scope", label: d.scope, type: "textarea", required: true }, { name: "ruleVersion", label: d.ruleVersion, type: "text", required: true },
          { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dkind_) },
        ]} />
      </section>
      <section className="card">
        <h2>{d.agents}</h2>
        {agents.length === 0 ? <p className="muted">{d.none}</p> : <ul className="small">{agents.map((a: Record<string, any>) => (
          <li key={a.id}><strong>{a.code}</strong> · {a.label} · {label(d.kind_, a.kind)}{a.substrate && <> · {a.substrate}</>}{a.expired_at && <> · <span className="state">{d.expired}</span> ({a.expiry_reason})</>}</li>
        ))}</ul>}
        <ActionForm compact endpoint="/api/v1/iros/agents" labels={labels(t, d.newAgent)} title={d.newAgent} fields={[
          { name: "code", label: d.code, type: "text", required: true }, { name: "label", label: d.label, type: "text", required: true },
          { name: "kind", label: d.kind, type: "select", options: opts(d.kind_) }, { name: "substrate", label: d.substrate, type: "text" },
          { name: "description", label: d.description, type: "textarea" }, { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dkind_) },
        ]} />
      </section>
      <section className="card">
        <h2>{d.protections}</h2>
        {protections.length === 0 ? <p className="muted">{d.none}</p> : protections.map((p: Record<string, any>) => (
          <div key={p.id} className="card">
            <p><strong>{p.code}</strong> · {label(d.mech_, p.mechanism)} · {label(d.mode_, p.resistance_mode)} · <span className="state">{label(d.finding_, p.finding.status)}</span>
              {p.expired_at && <> · <span className="state">{d.expiredBecause}: {p.expiry_reason}</span></>}</p>
            <ul className="small">{(["targetOperation", "actorCapability", "permittedIntervention", "referenceChallenge", "timeSupport", "resourceCost", "outcome", "fallback", "restorationTest", "correctionPath", "bearer", "regime"] as const).map((k) => (
              <li key={k}><strong>{d.pf[k]}</strong>: {p[k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)]}</li>))}</ul>
            <ul className="small muted">{p.finding.notInferred.map((n: string) => <li key={n}>{n}</li>)}</ul>
            <ActionForm compact endpoint={`/api/v1/iros/protections/${p.id}`} labels={labels(t, d.checkBearer)} title={d.checkBearer} fields={[
              { name: "bearer", label: d.pf.bearer, type: "text", required: true, defaultValue: p.bearer }, { name: "regime", label: d.pf.regime, type: "text", required: true, defaultValue: p.regime },
            ]} />
          </div>
        ))}
        <ActionForm endpoint="/api/v1/iros/protections" labels={labels(t, d.newProtection)} title={d.newProtection} fields={[
          { name: "code", label: d.code, type: "text", required: true }, { name: "mechanism", label: d.mechanism, type: "select", options: opts(d.mech_) },
          { name: "resistanceMode", label: d.rmode, type: "select", options: opts(d.mode_) },
          ...(["targetOperation", "actorCapability", "permittedIntervention", "referenceChallenge", "timeSupport", "resourceCost", "outcome", "fallback", "restorationTest", "correctionPath"] as const)
            .map((k) => ({ name: k, label: d.pf[k], type: "text" as const, required: true })),
          { name: "comparisonContract", label: d.pf.comparisonContract, type: "textarea" },
          { name: "bearer", label: d.pf.bearer, type: "text", required: true }, { name: "regime", label: d.pf.regime, type: "text", required: true },
          { name: "interventionFailed", label: d.pf.interventionFailed, type: "checkbox" },
          { name: "intervenerHadRoute", label: d.pf.intervenerHadRoute, type: "select", options: opts(d.route_), defaultValue: "unknown" },
          { name: "contribution", label: d.pf.contribution, type: "select", options: opts(d.contribution_), defaultValue: "unresolved" },
          { name: "contributionEvidence", label: d.pf.contributionEvidence, type: "textarea" },
          { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dkind_) },
        ]} />
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Iros params={params} /></Suspense>;
}
