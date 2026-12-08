import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm, type Field } from "@/components/rcs/action-form";
import { irosDict } from "@/lib/iros/i18n";
import { getSuccession } from "@/lib/iros/store";

async function Detail({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  await memberPage(lang);
  const d = irosDict(lang);
  const x = await getSuccession(id);
  const s = x.succession as Record<string, any>;
  const open = s.status === "proposed" || s.status === "handoff";
  const ep = (part: string) => `/api/v1/iros/successions/${id}/${part}`;
  const form = (part: string, title: string, fields: Field[]) => open && <ActionForm compact endpoint={ep(part)} labels={labels(t, d.add)} title={title} fields={fields} />;
  const phase: Field = { name: "phase", label: d.phase, type: "select", options: opts(d.phase_) };
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/iros`}>← {d.title}</Link></p>
      <h1>{s.code}</h1>
      <p>{label(d.skind_, s.kind)} · {s.predecessor} ({s.predecessor_label}){s.predecessor_expired_at && <> · {d.expired}</>} → {s.successor} ({s.successor_label})
        {s.predecessor_evaluator && <> · {s.predecessor_evaluator}{s.predecessor_evaluator_expired_at && ` (${d.expired})`} → {s.successor_evaluator}</>}</p>
      <p className="small">{d.scope}: {s.scope} · {d.ruleVersion}: {s.rule_version} · <span className="state">{label(d.status_, s.status)}</span> · {when(s.created_at, lang)}</p>
      <p className="notice small">{d.limits}</p>

      <section className="card">
        <h2>{d.gate}: {x.gate.adoptable ? d.adoptable : d.blocked}</h2>
        {x.gate.blockers.length > 0 && <ul className="small">{x.gate.blockers.map((b) => <li key={b}><code>{b}</code></li>)}</ul>}
        <ul className="small muted">{x.gate.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        {open && <ActionForm compact endpoint={ep("advance")} labels={labels(t, d.advance)} title={d.advance} fields={[
          { name: "to", label: d.status, type: "select", options: opts(d.to_).filter(([k]) => s.status === "proposed" ? k !== "completed" : k !== "handoff") },
        ]} />}
      </section>

      <section className="card">
        <h2>{d.shapes}</h2>
        <ul className="small">{x.shapes.map((r: any) => <li key={r.id}><strong>{label(d.shapeDisp_, r.disposition)}</strong> · {r.shape}{r.ms && ` · ${r.ms}`}{r.evidence && ` — ${r.evidence}`}{r.reason && ` — ${r.reason}`}</li>)}</ul>
        {form("shapes", d.shapes, [{ name: "shape", label: d.shape, type: "text", required: true }, { name: "ms", label: d.ms, type: "text" },
          { name: "disposition", label: d.disposition, type: "select", options: opts(d.shapeDisp_) }, { name: "evidence", label: d.evidence, type: "textarea" }, { name: "reason", label: d.reason, type: "textarea" }])}
      </section>

      <section className="card">
        <h2>{d.criteria}</h2>
        <p className="small muted">{d.oldPass}</p>
        <ul className="small">{x.criteria.map((r: any) => <li key={r.id}>{r.old_criterion} → {r.new_criterion} · {d.coverageGaps}: {r.coverage_gaps}</li>)}</ul>
        {form("criteria", d.criteria, [{ name: "oldCriterion", label: d.oldCriterion, type: "textarea", required: true }, { name: "newCriterion", label: d.newCriterion, type: "textarea", required: true },
          { name: "reason", label: d.reason, type: "textarea", required: true }, { name: "coverageGaps", label: d.coverageGaps, type: "textarea", required: true }, { name: "evidence", label: d.evidence, type: "textarea" }])}
      </section>

      <section className="card">
        <h2>{d.responsibility}</h2>
        <table className="small"><thead><tr><th>{d.relation}</th><th>{d.recordPreserved}</th><th>{d.currentCapacity}</th><th>{d.authority}</th></tr></thead>
          <tbody>{x.responsibilityReading.map((r) => <tr key={r.relation}><td>{label(d.rel_, r.relation)}</td><td>{r.recordPreserved ? "✓" : "—"}{r.recordWithoutCapacity && <> · <em>{d.recordWithoutCapacity}</em></>}</td>
            <td>{r.currentHolders.join(", ") || "—"}</td><td>{r.withAuthority.join(", ") || "—"}</td></tr>)}</tbody></table>
        <ul className="small">{x.responsibility.map((r: any) => <li key={r.id}>{label(d.phase_, r.phase)} · {label(d.rel_, r.relation)} · {r.holder} · {label(d.rdisp_, r.disposition)} · {d.currentCapacity} {label(d.tri_, r.current_capacity)} · {d.authority} {label(d.tri_, r.authority)}</li>)}</ul>
        {form("responsibility", d.responsibility, [{ name: "relation", label: d.relation, type: "select", options: opts(d.rel_) }, { name: "holder", label: d.holder, type: "text", required: true }, phase,
          { name: "disposition", label: d.disposition, type: "select", options: opts(d.rdisp_) }, { name: "recordPreserved", label: d.recordPreserved, type: "checkbox", defaultValue: true },
          { name: "currentCapacity", label: d.currentCapacity, type: "select", options: opts(d.tri_) }, { name: "authority", label: d.authority, type: "select", options: opts(d.tri_) },
          { name: "evidence", label: d.evidence, type: "textarea" }, { name: "reason", label: d.reason, type: "textarea" }])}
      </section>

      <section className="card">
        <h2>{d.capacities}</h2>
        <table className="small"><thead><tr><th>{d.capacity}</th>{(["before", "during", "after"] as const).map((p) => <th key={p}>{d.phase_[p]}</th>)}<th /></tr></thead>
          <tbody>{x.continuity.map((c) => <tr key={c.capacity}><td>{label(d.cap_, c.capacity)}</td><td>{label(d.cstat_, c.before)}</td><td>{label(d.cstat_, c.during)}</td><td>{label(d.cstat_, c.after)}</td><td><strong>{label(d.verdict_, c.verdict)}</strong></td></tr>)}</tbody></table>
        {form("capacities", d.capacities, [phase, { name: "capacity", label: d.capacity, type: "select", options: opts(d.cap_) }, { name: "holder", label: d.holder, type: "text", required: true },
          { name: "status", label: d.status, type: "select", options: opts(d.cstat_) }, { name: "evidence", label: d.evidence, type: "textarea" }])}
      </section>

      <section className="card">
        <h2>{d.challenges}</h2>
        <ul className="small">{x.challenges.map((r: any) => <li key={r.id}>{label(d.phase_, r.phase)} · {label(d.ckind_, r.kind)} · <strong>{label(d.out_, r.outcome)}</strong> · {r.description}</li>)}</ul>
        {form("challenges", d.challenges, [phase, { name: "kind", label: d.kind, type: "select", options: opts(d.ckind_) }, { name: "outcome", label: d.outcome, type: "select", options: opts(d.out_) },
          { name: "description", label: d.description, type: "textarea", required: true }, { name: "evidence", label: d.evidence, type: "textarea" }])}
      </section>

      <section className="card">
        <h2>{d.equivalence}</h2>
        <p className="small muted">{d.eqNote}</p>
        <ul className="small">{x.equivalence.map((r: any) => <li key={r.id}>{label(d.eq_, r.condition)} · <strong>{label(d.eqs_, r.status)}</strong>{r.ground && ` — ${r.ground}`}</li>)}</ul>
        {form("equivalence", d.equivalence, [{ name: "condition", label: d.condition, type: "select", options: opts(d.eq_) }, { name: "status", label: d.status, type: "select", options: opts(d.eqs_) }, { name: "ground", label: d.ground, type: "textarea" }])}
      </section>

      <section className="card">
        <h2>{d.declines}</h2>
        <ul className="small">{x.declines.map((r: any) => <li key={r.id}>{r.body} — {d.alternativeRoute}: {r.alternative_route}</li>)}</ul>
        {form("declines", d.declines, [{ name: "body", label: d.body, type: "text", required: true }, { name: "alternativeRoute", label: d.alternativeRoute, type: "textarea", required: true }])}
      </section>

      <section className="card">
        <h2>{d.individuation}</h2>
        <p className="small muted">{d.individuationNote}</p>
        <ul className="small">{x.individuation.map((r: any) => <li key={r.id}>{r.signal} · {r.joint_operation} · {r.status}{r.finding && ` — ${r.finding}`}
          {r.status === "open" && open && <ActionForm compact endpoint={ep("close-individuation")} labels={labels(t, d.close)} fixed={{ individuationId: r.id }} fields={[{ name: "finding", label: d.finding, type: "textarea", required: true }]} />}</li>)}</ul>
        {form("individuation", d.individuation, [{ name: "signal", label: d.signal, type: "textarea", required: true }, { name: "jointOperation", label: d.jointOperation, type: "textarea", required: true }])}
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Detail params={params} /></Suspense>;
}
