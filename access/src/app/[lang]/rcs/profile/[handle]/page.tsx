import Link from "next/link";
import { Suspense } from "react";
import { memberPage, canSeeWork } from "@/lib/rcs/auth";
import { profileByHandle } from "@/lib/rcs/works";
import { creditDimensions, redactFor } from "@/lib/rcs/credit";
import { q } from "@/lib/db";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";

const tone = (s: string) => (s === "established" ? "state solid" : s === "integrity_issue" || s === "partial" || s === "pending_response" ? "state warn" : "state dim");

async function Profile({ params }: { params: Promise<{ lang: string; handle: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { handle } = await params;
  const { me } = await memberPage(lang);
  const p = await profileByHandle(handle);
  if (!p) return <p className="notice bad">{t.errors.not_found}</p>;
  const self = p.id === me.id;
  const dimsAll = await creditDimensions(p.id);
  const dims = self ? dimsAll : redactFor(dimsAll);
  // Only contributions on works the viewer may see.
  const contribs = await q<{ id: string; ctype: string; description: string; status: string; work_id: string; work_title: string }>(
    `select c.id, c.ctype, c.description, c.status, w.id work_id, w.title work_title from rcs_contributions c join rcs_works w on w.id = c.work_id
      where c.contributor_profile_id = $2 and ${canSeeWork("w", 1)} order by c.created_at desc`, [me.id, p.id]);
  const works = await q<{ id: string; title: string; kind: string }>(`select w.id, w.title, w.kind from rcs_works w where w.owner_id = $2 and ${canSeeWork("w", 1)} order by w.created_at desc`, [me.id, p.id]);
  const pr = t.prof, e = t.enums;
  return (
    <>
      <h1>{p.display_name}</h1>
      <p className="muted">@{p.handle}{p.affiliation ? ` · ${p.affiliation}` : ""}{p.orcid ? ` · ORCID ${p.orcid}` : ""}{p.data_kind === "synthetic" && <> · <span className="badge synthetic">{t.common.synthetic}</span></>}</p>
      {p.bio && <p>{p.bio}</p>}

      <h2>{pr.credit}</h2>
      <p className="notice small">{pr.creditNote}</p>
      <div className="dims">{dims.map((d) => (
        <div key={d.dimension} className="card">
          <div className="spread"><strong>{label(e.dimension, d.dimension)}</strong><span className={tone(d.state)}>{label(e.dstate, d.state)}</span></div>
          <dl className="kv small">
            <dt>{pr.scale}</dt><dd>{label(e.scale, d.scale)}</dd>
            <dt>{pr.basis}</dt><dd>{d.basis.length ? (self ? <ul className="small">{d.basis.slice(0, 5).map((b, i) => <li key={i}>{b.type}: {b.label} ({when(b.at, lang)})</li>)}</ul> : `${d.basis.length} × ${[...new Set(d.basis.map((b) => b.type))].join(", ")}`) : "—"}</dd>
            <dt>{pr.measured}</dt><dd>{when(d.measuredAt, lang)}</dd>
            <dt>{pr.validUntil}</dt><dd>{when(d.validUntil, lang)}</dd>
            <dt>{pr.missing}</dt><dd>{d.missing ?? "—"}</dd>
            {d.dispute && <><dt>{pr.disputeOpen}</dt><dd>{d.dispute.status}</dd></>}
          </dl>
        </div>))}</div>
      {self && <details className="rcs-more"><summary>{pr.dispute}</summary>
        <ActionForm endpoint="/api/v1/rcs/credit/disputes" labels={labels(t, pr.dispute)} fields={[
          { name: "dimension", label: pr.credit, type: "select", options: opts(e.dimension) },
          { name: "grounds", label: t.ver.grounds, type: "textarea", required: true, maxLength: 4000 },
        ]} />
      </details>}

      <h2>{pr.contributions}</h2>
      <ul className="details-list">{contribs.map((c) => <li key={c.id}><strong>{label(e.ctype, c.ctype)}</strong> · <Link href={`/${lang}/rcs/registry/${c.work_id}`}>{c.work_title}</Link> · <span className="state">{label(e.cstatus, c.status)}</span><div className="small">{c.description}</div></li>)}</ul>
      <h2>{pr.works}</h2>
      <ul className="details-list">{works.map((w) => <li key={w.id}><Link href={`/${lang}/rcs/registry/${w.id}`}>{w.title}</Link> · <span className="small muted">{label(e.workKind, w.kind)}</span></li>)}</ul>

      {self && <ActionForm endpoint="/api/v1/rcs/me" method="PATCH" resetOnSuccess={false} labels={labels(t, t.common.save)} title={pr.edit} fields={[
        { name: "displayName", label: t.join.displayName, type: "text", required: true, maxLength: 80, defaultValue: p.display_name },
        { name: "affiliation", label: t.join.affiliation, type: "text", maxLength: 160, defaultValue: p.affiliation ?? "" },
        { name: "orcid", label: pr.orcid, type: "text", maxLength: 19, defaultValue: p.orcid ?? "" },
        { name: "bio", label: pr.bio, type: "textarea", maxLength: 1000, defaultValue: p.bio ?? "" },
      ]} />}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/profile/[handle]">) {
  return <Suspense fallback={<p className="muted">…</p>}><Profile params={params} /></Suspense>;
}
