import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { RsNav } from "@/components/rsrs/rs-nav";
import { rsDict, rsLabels } from "@/lib/rsrs/i18n";
import { listBearers } from "@/lib/rsrs/store";

type Row = Record<string, any>;

async function Bearers({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const d = rsDict(lang);
  const L = (s?: string) => rsLabels(labels(t), d, s);
  const bearers = await listBearers();
  return (
    <>
      <h1>{d.nav.bearers}</h1>
      <RsNav lang={lang} d={d} active="bearers" />
      <p>{d.bearersIntro}</p>
      {bearers.length === 0 && <p className="muted">{d.none}</p>}
      {bearers.map((b: Row) => {
        const mayClaim = b.kind !== "human" || b.profile_id === me.id;
        return (
          <section key={b.id} className="card">
            <h2>{b.name} <span className="small muted">{b.code}</span></h2>
            <p className="small">{label(d.bk_, b.kind)}{b.handle && <> @{b.handle}</>} · {d.owner}: {b.owner} · {d.domains}: {(b.failure_domains as string[]).join(", ") || <span className="state warn">{d.unknownDomains}</span>} ·{" "}
              {d.capacity} {Number(b.capacity)} · {d.costPerUnit} {Number(b.cost_per_unit)}{b.resource_code && <> · <code>{b.resource_code}</code></>} · {label(d.dk_, b.data_kind)}</p>
            <h3>{d.capabilities}</h3>
            {(b.capabilities as Row[]).length === 0 && <p className="small muted">{d.none}</p>}
            <ul className="small">{(b.capabilities as Row[]).map((c) => (
              <li key={c.id}>
                <code>{c.cap}</code> · {label(d.ck_, c.claim_kind)} · <span className={`state${c.live === "verified" ? "" : " warn"}`}>{label(d.cst_, c.live)}</span> · {c.description}
                {c.missing.length > 0 && <> · {d.missing}: {(c.missing as string[]).map((k) => label(d.tk_, k)).join(", ")}</>}
                {c.ignored > 0 && <> · {c.ignored} {d.ignored}</>}
                {c.valid_until && <> · {d.validUntil} {when(c.valid_until, lang)}</>}
                {(c.tests as Row[]).length > 0 && <ul>{(c.tests as Row[]).map((x, i) => <li key={i}>{label(d.tk_, x.kind)}: {label(d.out_, x.outcome)} · @{x.tested_by} · {x.evidence}</li>)}</ul>}
                {c.claimed_by !== me.id && b.profile_id !== me.id && <ActionForm compact endpoint={`/api/v1/rsrs/capabilities/${c.id}/tests`} labels={L(d.addTest)} fields={[
                  { name: "kind", label: d.testKind, type: "select", options: opts(d.tk_) }, { name: "outcome", label: d.outcome, type: "select", options: opts(d.out_) },
                  { name: "evidence", label: d.evidence, type: "text", required: true }]} />}
              </li>
            ))}</ul>
            {mayClaim && <ActionForm compact endpoint={`/api/v1/rsrs/bearers/${b.id}/capabilities`} labels={L(d.claim)} fields={[
              { name: "cap", label: d.cap, type: "text", required: true }, { name: "claimKind", label: d.claimKind, type: "select", options: opts(d.ck_) },
              { name: "description", label: d.description, type: "text", required: true }, { name: "validUntil", label: d.validUntil, type: "datetime" }]} />}
          </section>
        );
      })}
      <ActionForm endpoint="/api/v1/rsrs/bearers" labels={L(d.addBearer)} title={d.addBearer} fields={[
        { name: "code", label: d.code, type: "text", required: true, placeholder: "SEN-1" }, { name: "name", label: d.name, type: "text", required: true },
        { name: "kind", label: d.kind, type: "select", options: opts(d.bk_), defaultValue: "sensor" }, { name: "owner", label: d.owner, type: "text", required: true },
        { name: "failureDomains", label: d.failureDomains, type: "text" }, { name: "capacity", label: d.capacity, type: "number", min: 0.01, required: true, defaultValue: "10" },
        { name: "costPerUnit", label: d.costPerUnit, type: "number", min: 0, required: true, defaultValue: "1" }, { name: "resourceCode", label: d.resourceCode, type: "text" },
        { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dk_) },
      ]} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Bearers params={params} /></Suspense>;
}
