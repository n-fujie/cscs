import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { graph } from "@/lib/rcs/privacy";
import { label, rcsLang } from "@/lib/rcs/ui";
import { GraphSvg } from "@/components/rcs/graph-svg";

async function Graph({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const g = await graph(me.id);
  const e = t.enums;
  const kindLabel = (k: string, l: string) => (k === "contribution" ? label(e.ctype, l) : k === "ai_usage" ? `AI: ${label(e.aiExtent, l)}` : k === "relation" ? label(e.relation, l) : l);
  const name = (id: string) => g.nodes.find((n) => n.id === id)?.label ?? id;
  return (
    <>
      <h1>{t.graph.title}</h1>
      <p className="small muted">{t.graph.note}</p>
      <div className="legend">
        <span><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="currentColor" strokeWidth="2" /></svg>{e.cstatus.confirmed}</span>
        <span><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="currentColor" /></svg>{e.cstatus.claimed}</span>
        <span><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="currentColor" strokeDasharray="2 4" /></svg>{e.entityKind.ai_system}</span>
        <span><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="currentColor" strokeDasharray="8 4" /></svg>{t.reg.relations}</span>
      </div>
      {g.nodes.length === 0 ? <p className="muted">{t.graph.empty}</p> : <GraphSvg nodes={g.nodes} edges={g.edges} labelOf={kindLabel} />}
      <details className="rcs-more" open={lang === "ja" ? false : false}><summary>{t.graph.table}</summary>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{t.graph.from}</th><th>{t.graph.type}</th><th>{t.graph.to}</th><th>{t.graph.status}</th></tr></thead>
          <tbody>{g.edges.map((x, i) => <tr key={i}><td>{name(x.from)}</td><td>{kindLabel(x.kind, x.label)}</td><td>{name(x.to)}</td><td>{x.status ? label(e.cstatus, x.status) : ""}</td></tr>)}</tbody>
        </table></div>
      </details>
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/graph">) {
  return <Suspense fallback={<p className="muted">…</p>}><Graph params={params} /></Suspense>;
}
