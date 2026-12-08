import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";
import { RsNav } from "@/components/rsrs/rs-nav";
import { rsDict, rsLabels } from "@/lib/rsrs/i18n";
import { myBearer, problemDetail } from "@/lib/rsrs/store";
import { PARTICIPATION_ACTIONS, PATTERNS } from "@/lib/rsrs/core";

type Row = Record<string, any>;
const SELF_FROM: Record<string, string[]> = { refuse: ["active"], resume: ["refused"], exit: ["active", "refused"], appeal: ["exited", "refused"], reenter: ["eligible"] };

async function Problem({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  const { me } = await memberPage(lang);
  const d = rsDict(lang);
  const L = (s?: string) => rsLabels(labels(t), d, s);
  const x = await problemDetail(id).catch(() => null);
  if (!x) return <p className="notice bad">{d.err_.problem_not_found}</p>;
  const mine = await myBearer(me.id);
  const p = x.problem;
  const joined = x.participation.find((pa: Row) => pa.bearer_id === mine?.id);
  const isAuthority = p.authority_id === me.id;
  const last = x.rounds[0] as Row | undefined;
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/rsrs`}>← {d.back}</Link></p>
      <h1>{p.title} <span className="small muted">{p.code}</span></h1>
      <RsNav lang={lang} d={d} active={null} />
      <p>{p.question}</p>
      <p className="small">{label(d.pstat_, p.status)} · {d.authority}: {p.authority} · {when(p.interval_start, lang)} – {when(p.interval_end, lang)} · {d.budgetLeft}: {x.budgetLeft} / {Number(p.budget)} ·{" "}
        {d.policyInForce}: {label(d.pol_, x.policy.policy)}{x.policy.contractId && <> ({d.fromStandard} {p.contract_code})</>} · {label(d.dk_, p.data_kind)}</p>

      <h2>{d.graph}</h2>
      {x.operations.length === 0 && <p className="muted">{d.none}</p>}
      {x.operations.map((o: Row) => (
        <section key={o.id} className="card">
          <h3>{o.code} · {o.title} <span className="state">{label(d.ost_, o.status)}</span></h3>
          <p className="small">{(o.patterns as string[]).map((k) => label(d.pat_, k)).join(", ")} · {d.caps}: <code>{(o.caps as string[]).join(", ")}</code> · {d.duration}: {o.duration}
            {o.depends_codes.length > 0 && <> · {d.deps}: {o.depends_codes.join(", ")}</>}{o.replicates_code && <> · {d.replicates}: {o.replicates_code}</>}
            {o.hazard !== "none" && <> · <span className="state warn">{label(d.hz_, o.hazard)}</span></>}{o.exploratory && <> · {d.exploratory}</>}</p>
          <p className="small muted">{d.inputContract}: {o.input_contract} · {d.outputContract}: {o.output_contract} · {d.failureConditions}: {o.failure_conditions}</p>
          {o.evidence_valid_until && <p className="small">{d.validUntil}: {when(o.evidence_valid_until, lang)}</p>}
          {o.residual_functions && <p className="small">{d.residual}: {o.residual_functions}</p>}
          {o.status === "proposed" && <ActionForm compact endpoint={`/api/v1/rsrs/operations/${o.id}`} fixed={{ action: "validate" }} labels={L(d.validate)} fields={[
            { name: "validUntil", label: d.validUntil, type: "datetime", required: true }, { name: "evidence", label: d.evidence, type: "text", required: true }]} />}
          {o.status === "validated" && <ActionForm compact endpoint={`/api/v1/rsrs/operations/${o.id}`} fixed={{ action: "revalidate" }} labels={L(d.revalidate)} fields={[{ name: "reason", label: d.reason, type: "text", required: true }]} />}
          {["proposed", "validated"].includes(o.status) && <ActionForm compact danger endpoint={`/api/v1/rsrs/operations/${o.id}`} fixed={{ action: "cancel" }} labels={L(d.cancel)} fields={[{ name: "reason", label: d.reason, type: "text", required: true }]} />}
          {["proposed", "validated", "completed"].includes(o.status) && <ActionForm compact endpoint={`/api/v1/rsrs/operations/${o.id}`} fixed={{ action: "retire" }} labels={L(d.retire)} fields={[
            { name: "residualFunctions", label: d.residual, type: "textarea", required: true }, { name: "reason", label: d.reason, type: "text", required: true }]} />}
        </section>
      ))}
      {p.status === "active" && <ActionForm endpoint={`/api/v1/rsrs/problems/${p.id}/operations`} labels={L(d.addOp)} title={d.addOp} fields={[
        { name: "code", label: d.code, type: "text", required: true, placeholder: "AS-1" }, { name: "title", label: d.title, type: "text", required: true },
        { name: "patterns", label: d.patterns, type: "multi", options: PATTERNS.map((k) => [k, d.pat_[k]] as [string, string]), defaultValue: ["repetition"] },
        { name: "inputContract", label: d.inputContract, type: "text", required: true }, { name: "outputContract", label: d.outputContract, type: "text", required: true },
        { name: "failureConditions", label: d.failureConditions, type: "text", required: true }, { name: "caps", label: d.capsHint, type: "text", required: true },
        { name: "duration", label: d.duration, type: "number", min: 1, max: 1000, defaultValue: "2" }, { name: "dependsOn", label: d.depsHint, type: "text" },
        { name: "replicates", label: d.replicatesHint, type: "text" }, { name: "hazard", label: d.hazard, type: "select", options: opts(d.hz_) },
        { name: "exploratory", label: d.exploratory, type: "checkbox" }, { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dk_) },
      ]} />}

      <h2>{d.participation}</h2>
      <p className="small">{d.partIntro}</p>
      <ul>{x.participation.map((pa: Row) => {
        const self = pa.profile_id === me.id;
        return (
          <li key={pa.id}>{pa.code} {pa.handle && <span className="muted">@{pa.handle}</span>} · <span className="state">{label(d.pst_, pa.state)}</span>{" "}
            {self && PARTICIPATION_ACTIONS.filter((a) => SELF_FROM[a]?.includes(pa.state)).map((a) => (
              <ActionButton key={a} endpoint={`/api/v1/rsrs/participation/${pa.id}`} body={{ action: a, reason: d.pact_[a] }} label={d.pact_[a]} labels={L()} />))}
            {!self && pa.state === "appeal_pending" && <ActionButton endpoint={`/api/v1/rsrs/participation/${pa.id}`} body={{ action: "resolve", reason: d.pact_.resolve }} label={d.pact_.resolve} labels={L()} />}
          </li>
        );
      })}</ul>
      {!joined && (mine
        ? <ActionButton endpoint={`/api/v1/rsrs/problems/${p.id}/participation`} body={{ bearerId: mine.id }} label={d.joinAs} labels={L()} />
        : <p className="small muted"><Link href={`/${lang}/rcs/rsrs/bearers`}>{d.noHumanBearer}</Link></p>)}

      <h2>{d.rounds}</h2>
      <p className="small">{d.roundIntro}</p>
      {p.status === "active" && <ActionForm compact endpoint={`/api/v1/rsrs/problems/${p.id}/rounds`} labels={L(d.runRound)} fields={[
        { name: "policy", label: d.policy, type: "select", options: [["", d.policyInForce], ...opts(d.pol_)] }]} />}
      {last && (
        <section className="card">
          <p className="small">{when(last.created_at, lang)} · {label(d.pol_, last.policy)} · {last.created_by}</p>
          <h3>{d.unmet}</h3>
          {last.result.unmet.length === 0 ? <p className="small muted">{d.noUnmet}</p> : (
            <ul className="small">{last.result.unmet.map((u: Row) => <li key={u.op}><strong>{u.code}</strong>: {(u.reasons as string[]).map((r) => label(d.why_, r)).join("; ")}</li>)}</ul>)}
          <h3>{d.comparison}</h3>
          <table className="small">
            <thead><tr><th>{d.policyCol}</th><th>{d.assigned}</th><th>{d.replications}</th><th>{d.humanTime}</th><th>{d.machineTime}</th><th>{d.cost}</th><th>{d.concentration}</th><th>{d.regret}</th><th>{d.nonDominated}</th></tr></thead>
            <tbody>{last.comparison.results.map((r: Row) => (
              <tr key={r.policy}><td>{label(d.pol_, r.policy)}</td><td>{r.metrics.assigned}/{r.metrics.ready}</td><td>{r.metrics.replicationsPlaced}</td><td>{r.metrics.humanTime}</td><td>{r.metrics.machineTime}</td>
                <td>{r.metrics.cost}</td><td>{r.metrics.concentration}</td><td>{r.regret ?? "—"}</td><td>{r.nonDominated ? "✓" : ""}</td></tr>))}</tbody>
          </table>
          {!last.comparison.exact && <p className="small muted">{d.exactNA}</p>}
        </section>
      )}

      <h2>{d.assignments}</h2>
      {x.assignments.length === 0 && <p className="muted">{d.none}</p>}
      <ul>{x.assignments.map((a: Row) => {
        const inBundle = (a.human_ids as string[]).includes(mine?.id ?? "");
        const btn = (act: string, extra: Record<string, unknown> = {}) => <ActionButton key={act} endpoint={`/api/v1/rsrs/assignments/${a.id}`} body={{ action: act, ...extra }} label={label(d.aact_, act)} labels={L()} />;
        return (
          <li key={a.id} className="small">
            <strong>{a.op_code}</strong> · {d.bundle}: {(a.bearer_codes as string[]).join(" + ")} · {d.domains}: {(a.domains as string[]).join(", ") || d.unknownDomains} · {d.cost} {Number(a.cost)} · <span className="state">{label(d.ast_, a.status)}</span>
            {a.needs_approval && <> · <span className="state warn">{d.needsApproval}</span></>}
            {(a.consents as Row[]).length > 0 && <> · {d.consents}: {(a.consents as Row[]).map((c) => `${c.bearer} ${label(d.dec_, c.decision)}`).join(", ")}</>}
            {a.note && <> · {String(a.note).startsWith("sys:") ? label(d.sysNote_, String(a.note).slice(4)) : a.note}</>}{" "}
            {a.status === "proposed" && inBundle && <>{btn("consent")}{btn("refuse")}</>}
            {a.status === "proposed" && btn("reserve")}
            {a.status === "reserved" && !a.needs_approval && btn("start")}
            {a.status === "running" && btn("submit", { note: d.aact_.submit })}
            {a.status === "checking" && !inBundle && a.started_by !== me.id && <>{btn("verify_pass")}{btn("verify_fail")}</>}
            {["proposed", "reserved", "running"].includes(a.status) && inBundle && btn("withdraw")}
            {["proposed", "reserved", "running"].includes(a.status) && isAuthority && btn("cancel")}
            {a.status === "reserved" && a.needs_approval && <ActionForm compact endpoint={`/api/v1/rsrs/assignments/${a.id}`} fixed={{ action: "start" }} labels={L(d.aact_.start)} fields={[
              { name: "approvalProposalId", label: d.approvalId, type: "text", required: true }]} />}
          </li>
        );
      })}</ul>

      <h2>{d.review}</h2>
      <ActionForm endpoint={`/api/v1/rsrs/problems/${p.id}/reviews`} labels={L(d.review)} fields={[
        { name: "justified", label: d.justified, type: "select", options: opts(d.just_) }, { name: "reasons", label: d.reason, type: "textarea", required: true }]} />
      {x.reviews.length > 0 && <ul className="small">{x.reviews.map((r: Row) => <li key={r.id}>{when(r.created_at, lang)} · {label(d.just_, r.justified)} · {r.unmet} {d.unmetAtReview} · {r.reasons}</li>)}</ul>}
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Problem params={params} /></Suspense>;
}
