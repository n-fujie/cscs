import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { memberPage } from "@/lib/rcs/auth";
import { labels, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { documentDetail } from "@/lib/schedules/store";
import { ALL_KEYS, NOT_BINDING, SCHEDULES, type ScheduleKind } from "@/lib/schedules/core";
import { schT } from "@/lib/schedules/i18n";
import { ApiError } from "@/lib/http";

async function View({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  const { me } = await memberPage(lang);
  const d = schT(lang), ja = lang === "ja";
  let x: Awaited<ReturnType<typeof documentDetail>>;
  try { x = await documentDetail(me.id, id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
  const k = x.document.kind as ScheduleKind;
  const content = x.current.content as Record<string, string>;
  const name = (key: string) => { const [s, f] = key.split("."); const sec = SCHEDULES[k].find((q) => q.key === s); const fd = sec?.fields.find((q) => q.key === f); return sec && fd ? `${ja ? sec.ja : sec.en} · ${ja ? fd.ja : fd.en}` : key; };
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/schedules`}>← {d.back}</Link> · <Link href={`/${lang}/rcs/schedules/${id}/print`}>{d.printView}</Link></p>
      <h1>{x.document.code} — {x.document.title}</h1>
      <p className="small">{d[k]} · {d.dk[x.document.data_kind as keyof typeof d.dk]} · {d.version} {x.current.version}</p>
      <p className="small"><strong>{ja ? NOT_BINDING.ja : NOT_BINDING.en}</strong></p>
      <section className="card">
        <h2>{d.completeness}</h2>
        <table className="small"><tbody>{x.completeness.map((c) => {
          const sec = SCHEDULES[k].find((s) => s.key === c.section)!;
          return <tr key={c.section}><th>{ja ? sec.ja : sec.en}</th><td>{c.stated}/{c.of} {d.stated}</td></tr>;
        })}</tbody></table>
      </section>
      <section className="card">
        <ActionForm endpoint={`/api/v1/schedules/${id}`} labels={labels(t, d.correct)} title={d.correct} resetOnSuccess={false} group={{ content: ALL_KEYS[k] }} fields={[
          ...SCHEDULES[k].flatMap((s) => s.fields.map((f) => ({ name: `${s.key}.${f.key}`, label: `${ja ? s.ja : s.en} · ${ja ? f.ja : f.en}`, type: "textarea" as const, defaultValue: content[`${s.key}.${f.key}`] ?? "" }))),
          { name: "reason", label: d.reason, type: "text", required: true },
        ]} />
      </section>
      <section className="card">
        <h2>{d.history}</h2>
        {x.history.map((h) => (
          <div key={h.version}>
            <h3 className="small">{d.version} {h.version} · {when(h.created_at, lang)} · {h.reason ?? d.initial}</h3>
            {h.changes.length > 0 && <table className="small"><thead><tr><th>{d.field}</th><th>{d.before}</th><th>{d.after}</th></tr></thead>
              <tbody>{h.changes.map((c) => <tr key={c.field}><td>{name(c.field)}</td><td>{c.before || <span className="muted">{d.notStated}</span>}</td><td>{c.after || <span className="muted">{d.notStated}</span>}</td></tr>)}</tbody></table>}
          </div>
        ))}
      </section>
    </>
  );
}
export default function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><View params={params} /></Suspense>;
}
