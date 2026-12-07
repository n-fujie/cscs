import Link from "next/link";
import { Suspense } from "react";
import { memberOrNull } from "@/lib/rcs/auth";
import { listProposals, listRules } from "@/lib/rcs/governance";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { GOVERNED } from "@/lib/rcs/constants";

async function Governance({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const m = await memberOrNull();
  const [rules, proposals] = await Promise.all([listRules(), listProposals()]);
  const g = t.gov, e = t.enums, G = p2Dict(lang).gov;
  return (
    <>
      <h1>{g.title}</h1>
      <p className="notice small">{g.legitimacy}</p>
      <h2>{g.rules}</h2>
      {rules.map((r) => (
        <section key={r.code} className="card">
          <div className="spread"><strong>{r.code} · {r.current?.title ?? "—"}</strong>
            <span className="row">
              {r.current && <span className={r.current.status === "trial" ? "state warn" : "state solid"}>{label(e.rstatus, r.current.status)} v{r.current.version}</span>}
              {r.current?.founding && <span className="state dim">{g.founding}</span>}
              {r.expired && <span className="state warn">{g.expired}</span>}
            </span>
          </div>
          {r.current?.body && <p>{r.current.body}</p>}
          {r.current?.params && Object.keys(r.current.params).length > 0 && <p className="small"><strong>{G.current}:</strong> <span className="mono">{Object.entries(r.current.params).map(([k, v]) => `${k}=${v}`).join(" · ")}</span></p>}
          <p className="small muted">{r.current?.status === "trial" ? g.trial : g.expires}: {when(r.current?.expires_at, lang)} · {g.review}: {when(r.current?.review_at, lang)}</p>
          {r.history.length > 1 && <details className="rcs-more"><summary>{g.history}</summary><ul className="small">{r.history.map((h) => <li key={h.id}>v{h.version} · {label(e.rstatus, h.status)} · {h.title} · {when(h.effective_from, lang)}{h.proposal_id && <> · <Link href={`/${lang}/rcs/governance/${h.proposal_id}`}>→</Link></>}</li>)}</ul></details>}
        </section>
      ))}
      <h2>{g.proposals}</h2>
      {proposals.length === 0 ? <p className="muted">—</p> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{g.ptitle}</th><th>{g.code}</th><th>{g.pkind}</th><th>{t.graph.status}</th><th>{g.deliberationEnds}</th></tr></thead>
          <tbody>{proposals.map((p) => (
            <tr key={p.id}>
              <td><Link href={`/${lang}/rcs/governance/${p.id}`}>{p.title}</Link><div className="small muted">@{p.proposer_handle ?? "—"} · {label(e.ckind, "objection")}: {p.objections}</div></td>
              <td>{p.target_code}</td><td>{label(e.pkind, p.kind)}</td><td>{label(e.pstatus, p.status)}</td>
              <td className="small">{when(p.status === "trial" ? p.trial_until : p.deliberation_ends_at, lang)}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      {m ? (<>
        <ActionForm endpoint="/api/v1/rcs/proposals" labels={labels(t, g.propose)} title={g.propose} fields={[
          { name: "kind", label: g.pkind, type: "select", options: opts(e.pkind) },
          { name: "targetCode", label: g.code, type: "text", required: true, maxLength: 31, placeholder: "VER-1" },
          { name: "title", label: g.ptitle, type: "text", required: true, maxLength: 200 },
          { name: "proposedBody", label: g.body, type: "textarea", maxLength: 8000 },
          { name: "reason", label: g.reason, type: "textarea", required: true, maxLength: 4000 },
          { name: "impactAssessment", label: g.impact, type: "textarea", required: true, maxLength: 4000 },
          ...Object.entries(GOVERNED).map(([k, v]) => ({ name: k, label: `${G.params} · ${v.rule} · ${k} [${v.min}–${v.max}]`, type: "number" as const, min: v.min, max: v.max })),
        ]} group={{ proposedParams: Object.keys(GOVERNED) }} />
        <p className="small muted">{G.paramsHint}</p>
      </>) : <p className="small"><Link href={`/${lang}/rcs/join`}>{t.landing.join}</Link></p>}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/governance">) {
  return <Suspense fallback={<p className="muted">…</p>}><Governance params={params} /></Suspense>;
}
