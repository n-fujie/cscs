import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang, when } from "@/lib/rcs/ui";
import { PrintButton } from "@/components/rcs/print-button";
import { documentDetail } from "@/lib/schedules/store";
import { NOT_BINDING, SCHEDULES, type ScheduleKind } from "@/lib/schedules/core";
import { schT } from "@/lib/schedules/i18n";
import { ApiError } from "@/lib/http";

/** Print layout of the current version. "Save as PDF" in the browser's print dialog produces the PDF. */
async function View({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang } = await rcsLang(params);
  const { id } = await params;
  const { me } = await memberPage(lang);
  const d = schT(lang), ja = lang === "ja";
  let x: Awaited<ReturnType<typeof documentDetail>>;
  try { x = await documentDetail(me.id, id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
  const k = x.document.kind as ScheduleKind;
  const content = x.current.content as Record<string, string>;
  return (
    <article className="letter">
      <p className="no-print small"><Link href={`/${lang}/rcs/schedules/${id}`}>← {x.document.code}</Link> <PrintButton label={d.print} /></p>
      <h1>{d[k]}</h1>
      <p><strong>{x.document.code}</strong> — {x.document.title}<br />
        <span className="small">{d.version} {x.current.version} · {when(x.current.created_at, lang)} · {d.dk[x.document.data_kind as keyof typeof d.dk]}</span></p>
      <p className="small"><strong>{ja ? NOT_BINDING.ja : NOT_BINDING.en}</strong></p>
      {SCHEDULES[k].map((s) => (
        <section key={s.key}>
          <h2>{ja ? s.ja : s.en}</h2>
          <table className="small"><tbody>{s.fields.map((f) => {
            const v = content[`${s.key}.${f.key}`];
            return <tr key={f.key}><th style={{ width: "38%" }}>{ja ? f.ja : f.en}</th><td style={{ whiteSpace: "pre-wrap" }}>{v || <span className="muted">{d.notStated}</span>}</td></tr>;
          })}</tbody></table>
        </section>
      ))}
      <p className="small muted">{d.history}: {x.history.map((h) => `v${h.version} ${when(h.created_at, lang)}${h.reason ? ` (${h.reason})` : ""}`).join(" · ")}</p>
    </article>
  );
}
export default function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><View params={params} /></Suspense>;
}
