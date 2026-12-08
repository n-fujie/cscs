import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang, when } from "@/lib/rcs/ui";
import { ixDict } from "@/lib/integration/i18n";
import { replayRun } from "@/lib/integration/store";
import { ApiError } from "@/lib/http";

async function Run({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang } = await rcsLang(params);
  const { id } = await params;
  await memberPage(lang);
  const d = ixDict(lang);
  let x: Awaited<ReturnType<typeof replayRun>>;
  try { x = await replayRun(id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
  const verdict = !x.replay.sameModel ? d.otherModel : x.replay.identical ? d.identical : d.differs;
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/integration`}>← {d.back}</Link></p>
      <h1>{x.run.label}</h1>
      <section className="card">
        <h2>{d.replay}</h2>
        <p className={x.replay.identical ? "" : "notice"}><strong>{verdict}</strong></p>
        <table className="small"><tbody>
          <tr><th>model</th><td>{x.run.model_version}</td></tr>
          <tr><th>{d.seeds}</th><td>{x.run.seeds.join(", ")}</td></tr>
          <tr><th>{d.hash}</th><td className="mono">{x.run.result_hash}</td></tr>
          <tr><th>{d.replay}</th><td className="mono">{x.replay.replayHash ?? "—"}</td></tr>
          <tr><th>{d.created}</th><td>{when(x.run.created_at, lang)}</td></tr>
        </tbody></table>
        <pre className="small mono">{JSON.stringify(x.run.params, null, 2)}</pre>
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Run params={params} /></Suspense>;
}
