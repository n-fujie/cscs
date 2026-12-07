import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { labels, rcsLang } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";

async function Privacy({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const v = t.priv;
  return (
    <>
      <h1>{v.title}</h1>
      <ul className="details-list">{v.points.map((x) => <li key={x}>{x}</li>)}</ul>
      <h2>{v.export}</h2>
      <div className="row">
        <a className="btn secondary" href="/api/v1/rcs/me/export" download>{v.json}</a>
        <a className="btn secondary" href="/api/v1/rcs/me/export?format=csv" download>{v.csv}</a>
      </div>
      <h2>{v.delete}</h2>
      <p className="notice bad small">{v.points[3]} {v.points[4]}</p>
      <ActionForm endpoint="/api/v1/rcs/me/delete" danger labels={labels(t, v.deleteBtn)} fields={[{ name: "confirm", label: v.deleteType, type: "text", required: true, maxLength: 10 }]} done="✓" />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/privacy">) {
  return <Suspense fallback={<p className="muted">…</p>}><Privacy params={params} /></Suspense>;
}
