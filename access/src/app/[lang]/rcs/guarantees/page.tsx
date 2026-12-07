import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { guarantorLoad, listGuarantees, listOpportunities } from "@/lib/rcs/opportunity";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";

async function Guarantees({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const d = p2Dict(lang), g = d.guar;
  const [gs, load, os] = await Promise.all([listGuarantees(me.id), guarantorLoad(), listOpportunities(me.id)]);
  const L = labels(t);
  return (
    <>
      <h1>{g.title}</h1>
      <p className="notice small">{g.intro}</p>
      {gs.length === 0 && <p className="muted">{g.none}</p>}
      {gs.map((x) => {
        const mine = x.beneficiary_id === me.id;
        const myPledge = x.pledges.find((p) => p.guarantor_id === me.id && p.status !== "withdrawn" && p.status !== "replaced");
        const withdrawing = x.pledges.filter((p) => p.status === "withdrawing");
        return (
          <section key={x.id} className="card">
            <div className="spread"><strong>{x.purpose}</strong>
              <span className="row"><span className="state dim">{label(g.kind_, x.kind)}</span>
                <span className={x.state === "effective" ? "state solid" : "state warn"}>{label(g.state_, x.state)}</span></span>
            </div>
            <p className="small muted">{g.beneficiary}: @{x.beneficiary_handle ?? "—"}{x.opportunity_title && <> · {x.opportunity_title}</>} · {g.expires}: {when(x.expires_at, lang)} · <span className="mono">{x.id.slice(0, 8)}</span></p>
            <p className="small"><strong>{g.scope}:</strong> {x.scope}</p>
            <p className="small">{x.counted} {g.counted} · {x.groups} {g.groups} · {g.needs} {x.required.guarantors}/{x.required.groups}{x.notCounted > 0 && <> · {x.notCounted} {g.notCounted}</>}</p>
            {x.pledges.length > 0 && (
              <ul className="small">{x.pledges.map((p) => (
                <li key={p.id}>@{p.guarantor_handle ?? "—"}{p.affiliation && <> ({p.affiliation})</>} · {label(g.pstatus_, p.status)}{p.withdraw_effective_at && <> → {when(p.withdraw_effective_at, lang)}</>}
                  {p.independence_issues.length > 0 && <> · <span className="state warn">{p.independence_issues.map((i) => label(t.enums.issue, i.split(":").pop())).join(", ")}</span></>}
                  {" "}<span className="mono">{p.id.slice(0, 8)}</span></li>
              ))}</ul>
            )}
            {mine && x.state !== "revoked" && x.state !== "closed" && <ActionButton endpoint={`/api/v1/rcs/guarantees/${x.id}`} body={{ action: "revoke" }} label={g.revoke} labels={L} />}
            {!mine && myPledge && myPledge.status === "active" && (
              <ActionForm compact endpoint={`/api/v1/rcs/pledges/${myPledge.id}/withdraw`} labels={labels(t, g.withdraw)} fields={[{ name: "reason", label: g.reason, type: "text", required: true, maxLength: 1000 }]} />
            )}
            {!mine && !myPledge && x.status === "open" && x.state !== "expired" && (
              <ActionForm compact endpoint={`/api/v1/rcs/guarantees/${x.id}/pledges`} labels={labels(t, g.pledge)} fields={[
                { name: "commitment", label: g.commitment, type: "text", required: true, maxLength: 2000 },
                { name: "hoursPerMonth", label: g.hours, type: "number", min: 0, max: 160 },
                ...(withdrawing.length ? [{ name: "replacesId", label: g.replaces, type: "select" as const, options: [["", "—"] as [string, string], ...withdrawing.map((p) => [p.id, `@${p.guarantor_handle} (${p.id.slice(0, 8)})`] as [string, string])] }] : []),
              ]} />
            )}
          </section>
        );
      })}
      <h2>{g.load}</h2>
      {load.length === 0 ? <p className="muted">{g.none}</p> : (
        <div className="table-wrap"><table className="table"><tbody>{load.map((l) => <tr key={l.handle ?? ""}><td>@{l.handle}</td><td className="num">{l.live}</td></tr>)}</tbody></table></div>
      )}
      <ActionForm endpoint="/api/v1/rcs/guarantees" labels={labels(t, g.create)} title={g.create} fields={[
        { name: "kind", label: g.kind, type: "select", options: opts(g.kind_) },
        { name: "purpose", label: g.purpose, type: "text", required: true, maxLength: 2000 },
        { name: "scope", label: g.scope, type: "textarea", required: true, maxLength: 4000 },
        { name: "days", label: g.days, type: "number", required: true, min: 1, max: 730, defaultValue: "180" },
        { name: "opportunityId", label: g.opportunity, type: "select", options: [["", "—"], ...os.filter((o) => o.accepts_guarantee && o.status === "open").map((o) => [o.id, o.title] as [string, string])] },
      ]} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/guarantees">) {
  return <Suspense fallback={<p className="muted">…</p>}><Guarantees params={params} /></Suspense>;
}
