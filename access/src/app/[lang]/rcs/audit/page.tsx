import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { auditsNeedingReview, listAudits } from "@/lib/rcs/audits";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { ActionForm } from "@/components/rcs/action-form";

async function Audits({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const a = p2Dict(lang).audit;
  const [mine, needing] = await Promise.all([listAudits(me.id), auditsNeedingReview(me.id)]);
  const row = (x: { id: string; concern: string; status: string; work_title: string | null; created_at: Date | string; summary?: string }) => (
    <tr key={x.id}>
      <td><Link href={`/${lang}/rcs/audit/${x.id}`}>{label(a.concern_, x.concern)}</Link>{x.work_title && <div className="small muted">{x.work_title}</div>}</td>
      <td>{label(a.status_, x.status)}</td><td className="small">{when(x.created_at, lang)}</td>
    </tr>
  );
  return (
    <>
      <h1>{a.title}</h1>
      <p className="notice small">{a.intro}</p>
      <h2>{a.list}</h2>
      {mine.length === 0 ? <p className="muted">{a.none}</p> : <div className="table-wrap"><table className="table"><tbody>{mine.map(row)}</tbody></table></div>}
      <h2>{a.needing}</h2>
      {needing.length === 0 ? <p className="muted">{a.none}</p> : (needing as { id: string; concern: string; review_started_at: Date | null; reviewers: number }[]).map((x) => (
        <div key={x.id} className="card">
          <p><strong>{label(a.concern_, x.concern)}</strong> <span className="small muted">· {when(x.review_started_at, lang)} · {a.reviewers}: {x.reviewers}</span></p>
          <ActionForm compact endpoint={`/api/v1/rcs/audits/${x.id}/reviewers`} labels={labels(t, a.join)} fields={[
            { name: "coiDeclared", label: a.coiDeclared, type: "checkbox" },
            { name: "coiStatement", label: a.coiStatement, type: "text", maxLength: 1000 },
          ]} />
        </div>
      ))}
      <ActionForm endpoint="/api/v1/rcs/audits" labels={labels(t, a.newTitle)} title={a.newTitle} fields={[
        { name: "concern", label: a.concern, type: "select", options: opts(a.concern_) },
        { name: "workId", label: a.work, type: "text", maxLength: 36 },
        { name: "respondentHandle", label: a.respondentHandle, type: "text", maxLength: 40 },
        { name: "respondentLabel", label: a.respondentLabel, type: "text", maxLength: 160 },
        { name: "summary", label: a.summary, type: "textarea", required: true, maxLength: 4000 },
        { name: "ghostConditions", label: a.ghost, type: "multi", options: opts(a.ghost_) },
      ]} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/audit">) {
  return <Suspense fallback={<p className="muted">…</p>}><Audits params={params} /></Suspense>;
}
