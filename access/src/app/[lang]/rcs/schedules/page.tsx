import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { labels, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { listDocuments } from "@/lib/schedules/store";
import { NOT_BINDING, SCHEDULES, ALL_KEYS } from "@/lib/schedules/core";
import { schT } from "@/lib/schedules/i18n";

async function View({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const d = schT(lang);
  const docs = await listDocuments(me.id);
  const ja = lang === "ja";
  return (
    <>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      <p className="small"><strong>{ja ? NOT_BINDING.ja : NOT_BINDING.en}</strong></p>
      <section className="card">
        {docs.length === 0 ? <p className="muted">{d.none}</p> : (
          <table className="small"><thead><tr><th>{d.code}</th><th>{d.kind}</th><th>{d.title_}</th><th>{d.version}</th><th>{d.updated}</th></tr></thead>
            <tbody>{docs.map((x) => <tr key={x.id}><td><Link href={`/${lang}/rcs/schedules/${x.id}`}>{x.code}</Link></td><td>{x.kind}</td><td>{x.title}</td><td>{x.version}</td><td>{when(x.updated_at, lang)}</td></tr>)}</tbody></table>
        )}
      </section>
      {(["A", "B"] as const).map((k) => (
        <section className="card" key={k}>
          <h2>{d[k]}</h2>
          <ActionForm endpoint="/api/v1/schedules" labels={labels(t, d.create)} title={d.create} fixed={{ kind: k }} group={{ content: ALL_KEYS[k] }} fields={[
            { name: "code", label: d.code, type: "text", required: true, placeholder: k === "A" ? "SCH-A-1" : "SCH-B-1" },
            { name: "title", label: d.title_, type: "text", required: true },
            { name: "dataKind", label: d.dataKind, type: "select", options: Object.entries(d.dk) as [string, string][] },
            ...SCHEDULES[k].flatMap((s) => s.fields.map((f) => ({ name: `${s.key}.${f.key}`, label: `${ja ? s.ja : s.en} · ${ja ? f.ja : f.en}`, type: "textarea" as const }))),
          ]} />
        </section>
      ))}
    </>
  );
}
export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><View params={params} /></Suspense>;
}
