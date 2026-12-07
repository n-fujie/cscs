import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { listWorks } from "@/lib/rcs/works";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";

async function Registry({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const works = await listWorks(me.id);
  const r = t.reg, e = t.enums;
  return (
    <>
      <h1>{r.title}</h1>
      <p className="notice warn small">{r.disclaimer}</p>
      <h2>{r.list}</h2>
      {works.length === 0 ? <p className="muted">{r.none}</p> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{r.titleF}</th><th>{r.kind}</th><th>{r.visibility}</th><th>{r.owner}</th><th>{r.registeredAt}</th></tr></thead>
          <tbody>{works.map((w) => (
            <tr key={w.id}>
              <td><Link href={`/${lang}/rcs/registry/${w.id}`}>{w.title}</Link>{w.withdrawn_at && <> <span className="state dim">{r.withdrawn}</span></>}{w.data_kind === "synthetic" && <> <span className="badge synthetic">{t.common.synthetic}</span></>}</td>
              <td>{label(e.workKind, w.kind)}</td>
              <td>{label(e.visibility, w.visibility).split(" (")[0]}</td>
              <td>{w.owner_handle ? <Link href={`/${lang}/rcs/profile/${w.owner_handle}`}>@{w.owner_handle}</Link> : w.owner_name}</td>
              <td className="small">{when(w.created_at, lang)}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      <h2>{r.register}</h2>
      <ActionForm endpoint="/api/v1/rcs/works" labels={labels(t, r.register)} nest={{ version: ["sha256", "fileName", "byteSize"] }} fields={[
        { name: "kind", label: r.kind, type: "select", options: opts(e.workKind) },
        { name: "title", label: r.titleF, type: "text", required: true, maxLength: 300 },
        { name: "summary", label: r.summary, type: "textarea", maxLength: 4000 },
        { name: "visibility", label: r.visibility, type: "select", options: opts(e.visibility) },
        { name: "sha256", label: r.hash, type: "hash", hint: r.file, hashing: r.hashing, pasteLabel: r.orPaste, fileNameField: "fileName", sizeField: "byteSize" },
        { name: "fileName", label: r.fileName, type: "text", maxLength: 200 },
        { name: "license", label: r.license, type: "text", maxLength: 200 },
        { name: "externalUrl", label: r.externalUrl, type: "text", maxLength: 500, placeholder: "https://" },
        { name: "doi", label: r.doi, type: "text", maxLength: 200, placeholder: "10.xxxx/…" },
        { name: "aiTraining", label: r.aiTraining, type: "select", options: opts(e.aiTraining) },
      ]} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/registry">) {
  return <Suspense fallback={<p className="muted">…</p>}><Registry params={params} /></Suspense>;
}
