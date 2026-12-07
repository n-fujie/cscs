import Link from "next/link";
import { Suspense } from "react";
import { memberOrNull } from "@/lib/rcs/auth";
import { proposalDetail } from "@/lib/rcs/governance";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";

type Row = Record<string, any>;

async function Proposal({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  const m = await memberOrNull();
  const d = await proposalDetail(id).catch(() => null);
  if (!d) return <p className="notice bad">{t.errors.not_found}</p>;
  const g = t.gov, e = t.enums, p = d.proposal;
  const open = p.status === "deliberation" || p.status === "trial";
  const objections = (d.comments as Row[]).filter((c) => c.kind === "objection");
  const decisions = (p.decision_record as Row[]) ?? [];
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/governance`}>← {g.title}</Link></p>
      <h1>{p.title}</h1>
      <p><span className="state">{label(e.pstatus, p.status)}</span> · {label(e.pkind, p.kind)} {p.target_code} · @{p.proposer_handle ?? "—"}</p>
      <p className="small muted">{g.deliberationEnds}: {when(p.deliberation_ends_at, lang)}{p.trial_until && <> · {g.trialUntil}: {when(p.trial_until, lang)}</>}</p>
      <div className="grid grid-2">
        <div className="card"><h3 className="rcs-form-title">{d.current ? `${(d.current as Row).code} v${(d.current as Row).version}` : "—"}</h3><p className="small">{(d.current as Row | null)?.body ?? "—"}</p></div>
        <div className="card"><h3 className="rcs-form-title">{g.body}</h3><p className="small">{p.proposed_body ?? label(e.pkind, "retire")}</p></div>
      </div>
      {d.changes.length > 0 && <>
        <h3>{p2Dict(lang).gov.params}</h3>
        <div className="table-wrap"><table className="table small"><thead><tr><th></th><th className="num">{p2Dict(lang).gov.changes}</th></tr></thead>
          <tbody>{d.changes.map((c) => <tr key={c.key}><td className="mono">{c.key}</td><td className="num">{c.before ?? "—"} → {c.after}</td></tr>)}</tbody></table></div>
        <p className="small muted"><strong>{p2Dict(lang).gov.appliesTo}:</strong> {p2Dict(lang).gov.appliesToText}</p>
      </>}
      <h3>{g.reason}</h3><p>{p.reason}</p>
      <h3>{g.impact}</h3><p>{p.impact_assessment}</p>

      <h2>{g.votes}</h2>
      <p className="small">{(d.votes as Row[]).length ? (d.votes as Row[]).map((v) => `${g.round} ${v.round}: ${label(e.vote, v.choice)} ${v.n}`).join(" · ") : "—"}</p>
      {m && open && <div className="row">
        {(["yes", "no", "abstain"] as const).map((c) => <ActionButton key={c} endpoint={`/api/v1/rcs/proposals/${p.id}/votes`} body={{ choice: c }} label={`${g.vote}: ${e.vote[c]}`} labels={labels(t)} />)}
        <ActionButton endpoint={`/api/v1/rcs/proposals/${p.id}`} body={{ action: "tally" }} label={g.tally} labels={labels(t)} />
        {p.proposer_id === m.me.id && <ActionButton endpoint={`/api/v1/rcs/proposals/${p.id}`} body={{ action: "withdraw" }} label={g.withdraw} labels={labels(t)} />}
      </div>}

      <h2>{g.record}</h2>
      <ul className="details-list">{(d.comments as Row[]).map((c) => (
        <li key={c.id}><span className={c.kind === "objection" || c.kind === "minority_opinion" ? "state warn" : "state"}>{label(e.ckind, c.kind)}</span> @{c.author_handle ?? "—"} · {when(c.created_at, lang)}<div>{c.body}</div>{c.responds_to && <div className="small muted">↳ {String(c.responds_to).slice(0, 8)}</div>}</li>
      ))}</ul>
      {m && open && <ActionForm endpoint={`/api/v1/rcs/proposals/${p.id}/comments`} labels={labels(t, g.comment)} title={g.comment} fields={[
        { name: "kind", label: g.ckind, type: "select", options: opts(e.ckind) },
        { name: "body", label: t.reg.description, type: "textarea", required: true, maxLength: 4000 },
        { name: "respondsTo", label: g.respondsTo, type: "select", options: [["", "—"], ...objections.map((o) => [o.id, `${label(e.ckind, "objection")}: ${String(o.body).slice(0, 50)}`] as [string, string])] },
      ]} />}

      <h2>{g.appeals}</h2>
      <ul className="details-list">{(d.appeals as Row[]).map((a) => (
        <li key={a.id}>@{a.appellant_handle ?? "—"} · {a.status}<div>{a.grounds}</div>{a.resolution && <div className="small muted">{a.resolution}</div>}
          {m && a.status === "open" && <ActionForm compact endpoint={`/api/v1/rcs/appeals/${a.id}/resolve`} labels={labels(t, t.ver.resolve)} fields={[
            { name: "decision", label: t.ver.decision, type: "select", options: opts(e.decision) },
            { name: "resolution", label: t.ver.resolution, type: "text", required: true, maxLength: 4000 },
          ]} />}
        </li>))}</ul>
      {m && <details className="rcs-more"><summary>{g.appeal}</summary>
        <ActionForm endpoint={`/api/v1/rcs/proposals/${p.id}/appeals`} labels={labels(t, g.appeal)} fields={[{ name: "grounds", label: t.ver.grounds, type: "textarea", required: true, maxLength: 4000 }]} />
      </details>}

      {decisions.length > 0 && <><h2>{g.decision}</h2>{decisions.map((x, i) => (
        <div key={i} className="card">
          <strong>{g.round} {x.round}</strong> · {when(x.at, lang)} · {x.passed ? "✓" : "✗"}
          <ul className="small">{(x.checks as Row[]).map((c) => <li key={c.check}>{c.passed ? "✓" : "✗"} {label(e.check, c.check)} — {c.detail}</li>)}</ul>
          <p className="small muted">{label(e.ckind, "minority_opinion")} / {label(e.ckind, "objection")}: {x.minorityOpinionsKept}</p>
        </div>))}</>}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/governance/[id]">) {
  return <Suspense fallback={<p className="muted">…</p>}><Proposal params={params} /></Suspense>;
}
