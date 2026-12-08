import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";
import { PrNav } from "@/components/production/pr-nav";
import { prDict, prLabels } from "@/lib/production/i18n";
import { industryDetail, listWdtStudies } from "@/lib/production/store";
import { ACTION_RIGHT, CONFIGURATIONS, FAMILIES, FAMILY_KEYS, LINE_ACTIONS, WDT_FUNCTIONS, defaultWdtParams } from "@/lib/production/core";
import { ApiError } from "@/lib/http";

const f3 = (n: number) => (Math.round(n * 1000) / 1000).toString();

async function Detail({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { id } = await params;
  await memberPage(lang);
  const d = prDict(lang);
  const L = (submit?: string) => prLabels(labels(t), d, submit);
  let x: Awaited<ReturnType<typeof industryDetail>>;
  try { x = await industryDetail(id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; }
  const studies = await listWdtStudies();
  const ind = x.industry;
  const fx = x.fixture?.[lang];
  const v = (k: keyof NonNullable<typeof fx>, dbKey: string) => (fx ? fx[k] : ind[dbKey]);
  const yn = (b: boolean) => (b ? d.yes : d.no);
  const defaults = x.fixture ? defaultWdtParams(x.fixture) : { a: [0.97, 0.94, 0.9], wage: 18, decay: 0.01, renewal: 0.12, transition: 2 };
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/production`}>← {d.back}</Link></p>
      <h1>{v("name", "name")} <span className="muted small">{ind.code}{ind.scenario ? ` · ${d.scenario} ${ind.scenario}` : ""}</span></h1>
      <PrNav lang={lang} d={d} active={null} />

      <section className="card">
        <h2>{d.profile}</h2>
        <table className="small"><tbody>
          <tr><th>{d.assets}</th><td>{v("assets", "assets")}</td></tr>
          <tr><th>{d.labour}</th><td>{v("labour", "labour_dependence")}</td></tr>
          <tr><th>{d.capital}</th><td>{v("capital", "capital_dependence")}</td></tr>
          <tr><th>{d.automation}</th><td>{v("automation", "automation")}</td></tr>
          <tr><th>{d.maintenance}</th><td>{v("maintenance", "maintenance")}</td></tr>
          <tr><th>{d.energy}</th><td>{v("energy", "energy")} · {d.energyLimit}: {Number(ind.energy_limit)}</td></tr>
          <tr><th>{d.resources}</th><td>{v("resources", "resources")} · {d.resourceLimit}: {Number(ind.resource_limit)}</td></tr>
          <tr><th>{d.critical}</th><td>{v("critical", "critical_dependency")}</td></tr>
          <tr><th>{d.intervention}</th><td>{v("intervention", "intervention")}</td></tr>
          <tr><th>{d.defeat}</th><td>{v("defeat", "defeat_test")}</td></tr>
          <tr><th>{d.dataKind}</th><td>{label(d.dk_, ind.data_kind)}</td></tr>
        </tbody></table>
      </section>

      <section className="card">
        <h2>{d.line}</h2>
        {!x.resource && <p className="small muted">{d.noResource}</p>}
        {x.resource && <p className="small">{x.resource.code} · {x.resource.name} · {d.lineState}: <strong>{label(d.ls_, x.lineState)}</strong></p>}
        <ActionForm endpoint={`/api/v1/production/industries/${id}/link`} labels={L(d.linkResource)} compact fields={[{ name: "resourceCode", label: d.resourceCode, type: "text", required: true, placeholder: "LINE-1" }]} />
        {x.resource && <>
          <h3>{d.rightsHeld}</h3>
          {x.rights.length === 0 ? <p className="small muted">{d.noRights}</p> : (
            <table className="small">
              <thead><tr><th>{d.rightKind}</th><th>{d.holder}</th><th>{d.scope}</th><th>{d.validUntil}</th></tr></thead>
              <tbody>{x.rights.map((r) => <tr key={r.id}><td>{label(d.right_, r.right_kind)}</td><td>{r.holder}</td><td>{r.scope}</td><td>{r.revoked_at ? d.revoked : r.valid_until ? when(r.valid_until, lang) : "—"}</td></tr>)}</tbody>
            </table>)}
          <ActionForm endpoint={`/api/v1/production/industries/${id}/actions`} labels={L(d.act)} title={d.act} fields={[
            { name: "action", label: d.action, type: "select", options: LINE_ACTIONS.map((a) => [a, `${d.act_[a]} (${d.needsRight}: ${d.right_[ACTION_RIGHT[a]]})`] as [string, string]) },
            { name: "justification", label: d.justification, type: "textarea", required: true }, { name: "survivingRoute", label: d.survivingRoute, type: "textarea" },
          ]} />
        </>}
        {x.actions.length > 0 && <>
          <h3>{d.actionsLog}</h3>
          <ul className="small">{x.actions.map((a) => <li key={a.id}>{when(a.created_at, lang)} · {label(d.act_, a.action)} · {a.holder} · {a.justification}{a.surviving_route ? ` · ${d.survivingRoute}: ${a.surviving_route}` : ""}</li>)}</ul>
        </>}
      </section>

      <section className="card">
        <h2>{d.wdt}</h2>
        <p className="small">{d.wdtIntro}</p>
        {x.fixture && <ActionButton endpoint={`/api/v1/production/industries/${id}/wdt`} body={{ default: true }} label={d.runDefault} labels={L()} />}
        <ActionForm endpoint={`/api/v1/production/industries/${id}/wdt`} labels={L(d.runCustom)} title={d.runCustom} fields={[
          { name: "a1", label: d.a1, type: "number", min: 0, max: 1, step: 0.001, required: true, defaultValue: String(defaults.a[0]) },
          { name: "a2", label: d.a2, type: "number", min: 0, max: 1, step: 0.001, required: true, defaultValue: String(defaults.a[1]) },
          { name: "a3", label: d.a3, type: "number", min: 0, max: 1, step: 0.001, required: true, defaultValue: String(defaults.a[2]) },
          { name: "wage", label: d.wage, type: "number", min: 0, required: true, defaultValue: String(defaults.wage) },
          { name: "decay", label: d.decay, type: "number", min: 0, max: 1, step: 0.01, required: true, defaultValue: String(defaults.decay) },
          { name: "renewal", label: d.renewal, type: "number", min: 0, max: 1, step: 0.01, required: true, defaultValue: String(defaults.renewal) },
          { name: "transition", label: d.transition, type: "number", min: 0, required: true, defaultValue: String(defaults.transition) },
          { name: "dF", label: d.dF, type: "number", min: 0, max: 1, step: 0.01 }, { name: "dG", label: d.dG, type: "number", min: 0, max: 1, step: 0.01 },
          { name: "thresholdStudyId", label: d.study, type: "select", options: [["", d.noStudy], ...studies.map((s) => [s.id, s.title] as [string, string])] },
        ]} />
        {x.runs.map((r) => {
          const res = r.result;
          return (
            <div key={r.id} className="card small">
              <p>{when(r.created_at, lang)} · a = ({r.params.a.join(", ")}) · w {r.params.wage} · d {r.params.decay} · r {r.params.renewal} · k {r.params.transition}{r.study_title ? ` · ${r.study_title}` : ""}</p>
              <table className="small">
                <thead><tr><th></th>{WDT_FUNCTIONS.map((fn) => <th key={fn}>{d.fn_[fn]}</th>)}</tr></thead>
                <tbody>
                  <tr><th>{d.q0}</th>{res.q0.map((q: number, i: number) => <td key={i}>{f3(q)}</td>)}</tr>
                  <tr><th>{d.qMin}</th>{res.qMin.map((q: number, i: number) => <td key={i}>{f3(q)}</td>)}</tr>
                </tbody>
              </table>
              <p>{d.npv}: {(["retain", "partial", "terminate"] as const).map((k) => `${d.npv_[k]} ${f3(res.npv[k])}`).join(" · ")}</p>
              <p>T {yn(res.T)} · E {yn(res.E)} · D {yn(res.D)} · P {label(d.disp_, res.verdict.P)} · WDE {label(d.disp_, res.verdict.WDE)}</p>
              <p><strong>{d.compound}: {label(d.cmp_, res.verdict.compound)}</strong></p>
              {res.disconnection && <p>{d.disc} (D_F {r.d_f}, D_G {r.d_g}): {label(d.disc_, res.disconnection)}</p>}
              <ul>{res.verdict.notes.map((n: string) => <li key={n}>{d.note_[n] ?? n}</li>)}</ul>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2>{d.registers}</h2>
        <h3>{d.capitalReading}</h3>
        <table className="small">
          <tbody>{CONFIGURATIONS.map((c) => <tr key={c}><th>{d.cfg_[c]}</th><td>{label(d.cst_, x.capital.configurations[c])}</td></tr>)}</tbody>
        </table>
        <p className="small muted">{d.capitalNote}</p>
        <h3>{d.selfSub}</h3>
        <p className="small">{d.axisP}: {label(d.disp_, x.selfSubstitution.participation)} · {d.axisR}: {label(d.disp_, x.selfSubstitution.relationChange)} — {label(d.ss_, x.selfSubstitution.reading)}</p>
        {FAMILY_KEYS.map((fam) => {
          const states: Record<string, string> = fam === "capital" ? x.capital.predicates : (x.states as Record<string, Record<string, string>>)[fam];
          return (
            <details key={fam}>
              <summary>{d.fam_[fam]}</summary>
              <table className="small">
                <tbody>{(FAMILIES[fam] as readonly string[]).map((r) => <tr key={r}><th>{d.reg_[r] ?? r}</th><td>{label(d.disp_, states[r])}</td></tr>)}</tbody>
              </table>
              <ActionForm endpoint={`/api/v1/production/industries/${id}/observations`} labels={L(d.addObservation)} compact fixed={{ family: fam }} fields={[
                { name: "register", label: d.register, type: "select", options: (FAMILIES[fam] as readonly string[]).map((r) => [r, d.reg_[r] ?? r] as [string, string]) },
                { name: "disposition", label: d.disposition, type: "select", options: opts({ unresolved: d.disp_.unresolved, warranted: d.disp_.warranted, contradicted: d.disp_.contradicted }) },
                { name: "evidence", label: d.evidence, type: "textarea" }, { name: "intervalLabel", label: d.interval, type: "text", required: true, placeholder: "2026-Q4" },
              ]} />
            </details>
          );
        })}
      </section>

      <section className="card">
        <h2>{d.time}</h2>
        <p className="small">{d.timeIntro}</p>
        {x.times.map((tm) => (
          <div key={tm.id} className="card small">
            <p>{tm.cohort} ({tm.cohort_size}) · {tm.period_label} · {when(tm.created_at, lang)}</p>
            <ul>
              <li>{d.saved}: {tm.reading.saved}</li>
              <li>{d.returnedFree}: {tm.reading.returnedFree}</li>
              <li>{d.releasedUnsupported}: {tm.reading.releasedUnsupported}</li>
              <li>{d.reassigned}: {tm.reading.reassigned} · {d.unpaid}: {tm.reading.shiftedUnpaid} · {d.recaptured}: {tm.reading.recaptured}</li>
              <li>{d.unaccounted}: {tm.reading.unaccounted}</li>
              <li>{d.returnShare}: {tm.reading.returnShare == null ? "—" : `${Math.round(tm.reading.returnShare * 100)}%`}</li>
            </ul>
            <ul>{tm.reading.notes.map((n) => <li key={n}>{d.tnote_[n] ?? n}</li>)}</ul>
          </div>
        ))}
        <ActionForm endpoint={`/api/v1/production/industries/${id}/time`} labels={L(d.addTime)} title={d.addTime} fields={[
          { name: "cohort", label: d.cohort, type: "text", required: true }, { name: "cohortSize", label: d.cohortSize, type: "number", min: 5, required: true },
          { name: "periodLabel", label: d.period, type: "text", required: true, placeholder: "2026-Q4" },
          { name: "savedHours", label: d.saved, type: "number", min: 0, required: true }, { name: "returnedHours", label: d.returned, type: "number", min: 0, required: true },
          { name: "reassignedHours", label: d.reassigned, type: "number", min: 0 }, { name: "unpaidShiftHours", label: d.unpaid, type: "number", min: 0 },
          { name: "recapturedHours", label: d.recaptured, type: "number", min: 0 },
          { name: "incomeMaintained", label: d.income, type: "select", options: opts(d.inc_) },
          { name: "evidence", label: d.evidence, type: "textarea", required: true },
        ]} />
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Detail params={params} /></Suspense>;
}
