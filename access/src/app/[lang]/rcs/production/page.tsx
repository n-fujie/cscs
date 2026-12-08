import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { PrNav } from "@/components/production/pr-nav";
import { prDict, prLabels } from "@/lib/production/i18n";
import { listIndustries } from "@/lib/production/store";
import { fixtureFor, SCENARIOS } from "@/lib/production/core";

async function Overview({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = prDict(lang);
  const rows = await listIndustries();
  const nameOf = (r: Record<string, any>) => (!r.created_by && fixtureFor(r.scenario) ? fixtureFor(r.scenario)![lang].name : r.name);
  const critOf = (r: Record<string, any>) => (!r.created_by && fixtureFor(r.scenario) ? fixtureFor(r.scenario)![lang].critical : r.critical_dependency);
  return (
    <>
      <h1>{d.nav.overview}</h1>
      <PrNav lang={lang} d={d} active="overview" />
      <p>{d.intro}</p>
      <section className="card">
        <h2>{d.limits}</h2>
        <ul>{d.limit_.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <h2>{d.industries}</h2>
      <p className="small muted">{d.fixtures}</p>
      <table className="small">
        <thead><tr><th>{d.scenario}</th><th>{d.name}</th><th>{d.critical}</th><th>{d.limitsRow}</th><th>{d.runs}</th><th>{d.dataKind}</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td>{r.scenario ?? d.noScenario}</td>
            <td><Link href={`/${lang}/rcs/production/${r.id}`}>{nameOf(r)}</Link> <span className="muted">{r.code}</span></td>
            <td>{critOf(r)}</td>
            <td>{d.energy} {Number(r.energy_limit)} · {d.resources} {Number(r.resource_limit)}</td>
            <td>{r.runs} · {r.observations} {d.observations}</td>
            <td>{label(d.dk_, r.data_kind)}</td>
          </tr>
        ))}</tbody>
      </table>
      <ActionForm endpoint="/api/v1/production/industries" labels={prLabels(labels(t), d, d.newIndustry)} title={d.newIndustry} fields={[
        { name: "code", label: d.code, type: "text", required: true, placeholder: "IND-X1" }, { name: "name", label: d.name, type: "text", required: true },
        { name: "scenario", label: d.scenario, type: "select", options: [["", d.noScenario], ...SCENARIOS.map((s) => [s, s] as [string, string])] },
        { name: "assets", label: d.assets, type: "textarea", required: true }, { name: "labourDependence", label: d.labour, type: "textarea", required: true },
        { name: "capitalDependence", label: d.capital, type: "textarea", required: true }, { name: "automation", label: d.automation, type: "textarea", required: true },
        { name: "maintenance", label: d.maintenance, type: "text", required: true }, { name: "energy", label: d.energy, type: "text", required: true },
        { name: "resources", label: d.resources, type: "text", required: true },
        { name: "energyLimit", label: d.energyLimit, type: "number", min: 0, required: true }, { name: "resourceLimit", label: d.resourceLimit, type: "number", min: 0, required: true },
        { name: "criticalDependency", label: d.critical, type: "text", required: true }, { name: "intervention", label: d.intervention, type: "text", required: true },
        { name: "defeatTest", label: d.defeat, type: "text", required: true }, { name: "resourceCode", label: d.resourceCode, type: "text", placeholder: "LINE-1" },
        { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dk_) },
      ]} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Overview params={params} /></Suspense>;
}
