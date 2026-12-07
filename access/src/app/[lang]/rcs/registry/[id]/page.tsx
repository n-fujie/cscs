import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { listEntities, listWorks, workDetail } from "@/lib/rcs/works";
import { label, labels, opts, rcsLang, short, when } from "@/lib/rcs/ui";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";
import { HashCheck } from "@/components/rcs/hash-check";
import { attributionsFor, evidenceFacetsFor, relationClaimsFor } from "@/lib/rcs/attribution";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { MSOI_INTERVALS } from "@/lib/rcs/constants";

type Row = Record<string, any>;

async function Work({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  const { me } = await memberPage(lang);
  const d = await workDetail(me.id, id).catch(() => null);
  if (!d) return <p className="notice bad">{t.errors.not_found}</p>;
  const [entities, others, attrs, claims, facets] = await Promise.all([listEntities(), listWorks(me.id), attributionsFor(me.id, id), relationClaimsFor(me.id, id),
    Promise.all((d.evidence as Row[]).map((x) => evidenceFacetsFor(me.id, x.id).catch(() => []).then((f) => [x.id as string, f] as const)))]);
  const facetMap = new Map(facets);
  const p2 = p2Dict(lang), A = p2.attr, RC = p2.rc;
  const r = t.reg, e = t.enums, L = labels(t);
  const w = d.work;
  const isOwner = w.owner_id === me.id;
  const api = `/api/v1/rcs/works/${w.id}`;
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/registry`}>← {r.title}</Link></p>
      <h1>{w.title}</h1>
      <dl className="kv">
        <dt>{r.kind}</dt><dd>{label(e.workKind, w.kind)}</dd>
        <dt>{r.owner}</dt><dd>{w.owner_handle ? <Link href={`/${lang}/rcs/profile/${w.owner_handle}`}>@{w.owner_handle}</Link> : w.owner_name}</dd>
        <dt>{r.registeredAt}</dt><dd>{when(w.created_at, lang)}</dd>
        <dt>{r.visibility}</dt><dd>{label(e.visibility, w.visibility)}{w.withdrawn_at && <> · <span className="state dim">{r.withdrawn}</span></>}</dd>
        <dt>{r.aiTraining}</dt><dd>{label(e.aiTraining, w.ai_training)}</dd>
        {w.license && <><dt>{r.license}</dt><dd>{w.license}</dd></>}
        {w.doi && <><dt>{r.doi}</dt><dd>{w.doi}</dd></>}
        {w.external_url && <><dt>{r.externalUrl}</dt><dd><a href={w.external_url} rel="noopener nofollow">{w.external_url}</a></dd></>}
      </dl>
      {w.summary && <p>{w.summary}</p>}

      <h2>{r.versions}</h2>
      <p className="notice warn small">{r.disclaimer}</p>
      <ul className="details-list">{(d.versions as Row[]).map((v) => <li key={v.id}><span className="mono">{v.sha256}</span><br /><span className="small muted">{v.file_name ?? ""} {v.byte_size ? `· ${v.byte_size} B` : ""} · {r.registeredAt}: {when(v.registered_at, lang)}{v.note ? ` · ${v.note}` : ""}</span></li>)}</ul>
      <HashCheck workId={w.id} t={{ title: r.check, hint: r.file, hashing: r.hashing, match: r.match, noMatch: r.noMatch, error: t.common.error }} />
      {isOwner && <>
        <ActionForm endpoint={`${api}/versions`} labels={labels(t, r.addVersion)} title={r.addVersion} fields={[
          { name: "sha256", label: r.hash, type: "hash", hint: r.file, hashing: r.hashing, pasteLabel: r.orPaste, fileNameField: "fileName", sizeField: "byteSize" },
          { name: "fileName", label: r.fileName, type: "text", maxLength: 200 },
          { name: "note", label: r.note, type: "text", maxLength: 500 },
        ]} />
        <ActionForm endpoint={api} method="PATCH" labels={labels(t, t.common.save)} title={r.edit} resetOnSuccess={false} fields={[
          { name: "visibility", label: r.visibility, type: "select", options: opts(e.visibility), defaultValue: w.visibility },
          { name: "withdrawn", label: r.withdraw, type: "checkbox", defaultValue: !!w.withdrawn_at },
        ]} />
      </>}

      <h2>{r.contributions}</h2>
      <ul className="details-list">{(d.contributions as Row[]).map((c) => {
        const who = c.contributor_handle ? <Link href={`/${lang}/rcs/profile/${c.contributor_handle}`}>@{c.contributor_handle}</Link> : c.contributor_deleted ? "Deleted member" : c.entity_name ? `${c.entity_name} (${label(e.entityKind, c.entity_kind)})` : c.contributor_label ?? "—";
        const party = isOwner || c.contributor_profile_id === me.id;
        return (
          <li key={c.id}>
            <strong>{label(e.ctype, c.ctype)}</strong> · {who} · <span className={c.status === "confirmed" ? "state solid" : "state"}>{label(e.cstatus, c.status)}</span>
            <div className="small">{c.description}</div>
            {c.dispute_reason && <div className="small muted">{r.reason}: {c.dispute_reason}</div>}
            {party && c.status !== "withdrawn" && <div>
              {c.claimed_by !== me.id && c.status !== "confirmed" && <ActionButton endpoint={`/api/v1/rcs/contributions/${c.id}`} body={{ action: "confirm" }} label={r.confirm} labels={L} />}
              <ActionForm compact endpoint={`/api/v1/rcs/contributions/${c.id}`} fixed={{ action: "dispute" }} labels={labels(t, r.dispute)} fields={[{ name: "reason", label: r.reason, type: "text", required: true, maxLength: 2000 }]} />
              {(c.claimed_by === me.id || c.contributor_profile_id === me.id) && <ActionButton endpoint={`/api/v1/rcs/contributions/${c.id}`} body={{ action: "withdraw" }} label={r.withdrawC} labels={L} />}
            </div>}
          </li>
        );
      })}</ul>
      <ActionForm endpoint={`${api}/contributions`} labels={labels(t, r.addContribution)} title={r.addContribution} fields={[
        { name: "ctype", label: r.ctype, type: "select", options: opts(e.ctype) },
        { name: "description", label: r.description, type: "textarea", required: true, maxLength: 2000 },
        ...(isOwner ? [
          { name: "contributorHandle", label: r.contributor, type: "text" as const, maxLength: 40 },
          { name: "contributorEntityId", label: r.entity, type: "select" as const, options: [["", "—"] as [string, string], ...entities.filter((x) => x.kind !== "ai_system").map((x) => [x.id, `${x.name} (${label(e.entityKind, x.kind)})`] as [string, string])] },
          { name: "contributorLabel", label: r.label, type: "text" as const, maxLength: 160 },
        ] : []),
      ]} />

      <h2>{r.ai}</h2>
      <ul className="details-list">{(d.aiUsage as Row[]).map((a) => <li key={a.id}><strong>{a.system_name}</strong> · {label(e.aiExtent, a.extent)}<div className="small">{a.purpose}</div></li>)}</ul>
      {isOwner && <ActionForm endpoint={`${api}/ai-usage`} labels={labels(t, r.addAi)} title={r.addAi} fields={[
        { name: "entityId", label: r.aiSystem, type: "select", options: entities.filter((x) => x.kind === "ai_system").map((x) => [x.id, x.name]) },
        { name: "purpose", label: r.purpose, type: "text", required: true, maxLength: 1000 },
        { name: "extent", label: r.extent, type: "select", options: opts(e.aiExtent) },
      ]} />}
      <details className="rcs-more"><summary>{r.newEntity}</summary>
        <ActionForm endpoint="/api/v1/rcs/entities" labels={labels(t, t.common.save)} fields={[
          { name: "kind", label: r.entityKind, type: "select", options: opts(e.entityKind) },
          { name: "name", label: r.entityName, type: "text", required: true, maxLength: 160 },
        ]} />
      </details>

      <h2>{r.relations}</h2>
      <ul className="details-list">{(d.relations as Row[]).map((x) => <li key={x.id}>{x.direction === "out" ? "→" : "←"} <strong>{label(e.relation, x.relation)}</strong> · <Link href={`/${lang}/rcs/registry/${x.other_id}`}>{x.other_title}</Link>{x.note && <div className="small muted">{x.note}</div>}</li>)}</ul>
      {isOwner && <ActionForm endpoint={`${api}/relations`} labels={labels(t, r.addRelation)} title={r.addRelation} fields={[
        { name: "relation", label: r.relation, type: "select", options: opts(e.relation) },
        { name: "toWorkId", label: r.toWork, type: "select", options: others.filter((o) => o.id !== w.id).map((o) => [o.id, o.title]) },
        { name: "note", label: r.note, type: "text", maxLength: 1000 },
      ]} />}

      <h2>{A.title}</h2>
      <p className="small muted">{A.intro}</p>
      {attrs.length === 0 ? <p className="muted">—</p> : (
        <ul className="details-list">{attrs.map((a) => (
          <li key={a.id}>
            <strong>{label(A.rel, a.relation)}</strong> · {a.holder_handle ? `@${a.holder_handle}` : a.entity_name ? `${a.entity_name} (${label(e.entityKind, a.entity_kind)})` : a.holder_label}
            {" "}<span className={a.verification === "supported" ? "state solid" : a.verification === "claimed" ? "state dim" : "state warn"}>{label(p2.claimStatus, a.verification)}</span>
            {a.status === "withdrawn" && <> <span className="state dim">{A.withdrawn}</span></>}{a.msoi_interval && <> · {a.msoi_interval}</>}
            <div className="small">{a.description}</div>
            <div className="small muted">{A.basis}: {a.basis}{a.rule_reference && <> · {A.rule}: {a.rule_reference}</>} · <span className="mono">{a.id.slice(0, 8)}</span></div>
            {a.status !== "withdrawn" && (isOwner || a.holder_profile_id === me.id) && <ActionButton endpoint={`/api/v1/rcs/attributions/${a.id}`} body={{ action: "withdraw" }} label={A.withdraw} labels={L} />}
          </li>))}</ul>
      )}
      <ActionForm endpoint={`${api}/attributions`} labels={labels(t, A.add)} title={A.add} fields={[
        { name: "relation", label: A.relation, type: "select", options: opts(A.rel) },
        { name: "holderHandle", label: A.holderHandle, type: "text", maxLength: 40, placeholder: isOwner ? "" : me.handle },
        { name: "holderEntityId", label: A.holderEntity, type: "select", options: [["", "—"], ...entities.map((x) => [x.id, `${x.name} (${label(e.entityKind, x.kind)})`] as [string, string])] },
        { name: "holderLabel", label: A.holderLabel, type: "text", maxLength: 160 },
        { name: "description", label: A.description, type: "textarea", required: true, maxLength: 2000 },
        { name: "basis", label: A.basis, type: "textarea", required: true, maxLength: 4000 },
        { name: "ruleReference", label: `${A.rule} — ${A.ruleHint}`, type: "text", maxLength: 1000 },
        { name: "msoiInterval", label: A.interval, type: "select", options: [["", A.none], ...MSOI_INTERVALS.map((m) => [m, m] as [string, string])] },
      ]} />

      <h2>{RC.title}</h2>
      <p className="small muted">{RC.intro}</p>
      {claims.length === 0 ? <p className="muted">—</p> : (
        <ul className="details-list">{claims.map((c) => (
          <li key={c.id}><strong>{label(RC.aspect_, c.aspect)}</strong> · {c.from_work === w.id ? "→" : "←"} <Link href={`/${lang}/rcs/registry/${c.from_work === w.id ? c.to_work : c.from_work}`}>{c.other_title}</Link>
            {" "}<span className={c.verification === "supported" ? "state solid" : c.verification === "claimed" ? "state dim" : "state warn"}>{label(p2.claimStatus, c.verification)}</span>
            <div className="small">{c.basis}</div><div className="small muted">@{c.asserted_handle ?? "—"} · {when(c.created_at, lang)} · <span className="mono">{c.id.slice(0, 8)}</span></div></li>))}</ul>
      )}
      <ActionForm endpoint={`${api}/relation-claims`} labels={labels(t, RC.add)} title={RC.add} fields={[
        { name: "aspect", label: RC.aspect, type: "select", options: opts(RC.aspect_) },
        { name: "toWorkId", label: RC.toWork, type: "select", options: others.filter((o) => o.id !== w.id).map((o) => [o.id, o.title]) },
        { name: "basis", label: RC.basis, type: "textarea", required: true, maxLength: 4000 },
      ]} />

      <h2>{t.ev.title}</h2>
      <p className="small muted">{t.ev.classesNote}</p>
      <ul className="details-list">{(d.evidence as Row[]).map((x) => (
        <li key={x.id}>
          <span className="state">{label(e.evClass, x.evidence_class)}</span> <strong>{label(e.evKind, x.kind)}</strong> · {label(e.visibility, x.visibility).split(" (")[0]}{x.withdrawn_at && <> · <span className="state dim">{t.ev.withdraw}: {x.withdrawn_reason}</span></>}
          <div className="small">{x.description}</div>
          <div className="small muted">{t.ev.path}: {x.acquisition_path}</div>
          {x.sha256 && <div className="mono">{x.sha256}</div>}
          {x.reference && <div className="small">{x.reference}</div>}
          <div className="small muted">{t.ev.recorded}: {when(x.recorded_at, lang)}{x.ts_authority && <> · {t.ev.independentTs}: {x.ts_authority}, {when(x.ts_value, lang)}</>}</div>
          {x.supersedes_id && <div className="small muted">↻ {short(x.supersedes_id)}</div>}
          {(facetMap.get(x.id) ?? []).length > 0 && <details className="rcs-more"><summary>{p2.facets.title}</summary><dl className="kv small">{(facetMap.get(x.id) ?? []).map((f) => (
            <div key={f.facet}><dt>{label(p2.facets.facet, f.facet)}</dt><dd>{label(p2.facets.state, f.state)}<div className="muted">{f.detail}</div></dd></div>
          ))}</dl></details>}
          {x.owner_id === me.id && !x.withdrawn_at && <ActionForm compact endpoint={`/api/v1/rcs/evidence/${x.id}/withdraw`} labels={labels(t, t.ev.withdraw)} fields={[{ name: "reason", label: r.reason, type: "text", required: true, maxLength: 1000 }]} />}
        </li>))}</ul>
      <ActionForm endpoint={`${api}/evidence`} labels={labels(t, t.ev.add)} title={t.ev.add} fields={[
        { name: "evidenceClass", label: t.ev.class, type: "select", options: opts(e.evClass) },
        { name: "kind", label: t.ev.kind, type: "select", options: opts(e.evKind) },
        { name: "description", label: r.description, type: "textarea", required: true, maxLength: 4000 },
        { name: "acquisitionPath", label: t.ev.path, type: "text", required: true, maxLength: 1000 },
        { name: "sha256", label: r.hash, type: "hash", hint: r.file, hashing: r.hashing, pasteLabel: r.orPaste },
        { name: "reference", label: t.ev.reference, type: "text", maxLength: 500 },
        { name: "contributionId", label: t.ev.contribution, type: "select", options: [["", "—"], ...(d.contributions as Row[]).map((c) => [c.id, `${label(e.ctype, c.ctype)}: ${String(c.description).slice(0, 40)}`] as [string, string])] },
        { name: "tsAuthority", label: t.ev.tsAuthority, type: "text", maxLength: 200 },
        { name: "tsValue", label: t.ev.tsValue, type: "datetime" },
        { name: "tsToken", label: t.ev.tsToken, type: "textarea", maxLength: 8000 },
        { name: "visibility", label: r.visibility, type: "select", options: opts(e.visibility) },
        { name: "supersedesId", label: t.ev.supersedes, type: "text", maxLength: 36 },
      ]} />

      <h2>{r.requests}</h2>
      <ul className="details-list">{(d.requests as Row[]).map((q) => <li key={q.id}><strong>{label(e.reqKind, q.kind)}</strong> · {label(e.target, q.target_type)} · {when(q.created_at, lang)}<div className="small">{q.question}</div>{q.owner_response && <div className="small muted">{t.ver.response}: {q.owner_response}</div>}</li>)}</ul>
      <p className="small"><Link href={`/${lang}/rcs/verification`}>{t.nav.verification} →</Link></p>
      <ActionForm endpoint="/api/v1/rcs/requests" fixed={{ workId: w.id }} labels={labels(t, r.newRequest)} title={r.newRequest} fields={[
        { name: "kind", label: r.reqKind, type: "select", options: opts(e.reqKind) },
        { name: "targetType", label: r.target, type: "select", options: opts(e.target) },
        { name: "targetId", label: `${r.target} (id)`, type: "select", options: [[w.id, `${label(e.target, "work")}: ${w.title}`], ...(d.contributions as Row[]).map((c) => [c.id, `${label(e.target, "contribution")}: ${label(e.ctype, c.ctype)}`] as [string, string]), ...(d.evidence as Row[]).map((x) => [x.id, `${label(e.target, "evidence")}: ${String(x.description).slice(0, 40)}`] as [string, string])] },
        { name: "question", label: r.questionF, type: "textarea", required: true, maxLength: 2000 },
      ]} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/registry/[id]">) {
  return <Suspense fallback={<p className="muted">…</p>}><Work params={params} /></Suspense>;
}
