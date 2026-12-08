import type { Lang } from "@/lib/i18n";
import { ActionButton, ActionForm } from "@/components/rcs/action-form";
import { rcDict, rcLabels } from "@/lib/recourse/i18n";
import { ACCESS_STAGES } from "@/lib/recourse/core";
import type { listAccess } from "@/lib/recourse/store";

type Access = Awaited<ReturnType<typeof listAccess>>;

/** Case detail: the separate states after approval, where the chain stops, and the route. */
export function AccessSection({ lang, caseId, access, write }: { lang: Lang; caseId: string; access: Access; write: boolean }) {
  const d = rcDict(lang);
  const r = access.reading;
  const other = access.route === "platform" ? "staffed" : "platform";
  return (
    <section className="card" style={{ marginTop: 16 }}>
      <h2>{d.access}</h2>
      <p className="small muted">{d.intro}</p>
      <dl className="kv">
        <dt>{d.gap}</dt><dd><strong>{d.gap_[r.gap]}</strong></dd>
        <dt>{d.routeCont}</dt><dd>{d.rc_[r.route]}</dd>
        {r.ended && <><dt>{d.ended}</dt><dd>{d.stage_[r.ended]}</dd></>}
        <dt>{d.clocks}</dt><dd>{(["credit", "system", "bodily"] as const).map((k) => `${d.clock_[k]} ${r.clocks[k]}`).join(" · ")}</dd>
        <dt>{d.route}</dt><dd>{d.route_[access.route]} {write && <ActionButton endpoint={`/api/v1/org/cases/${caseId}/route-assignment`} method="PUT" body={{ route: other }} label={`${d.setRoute}: ${d.route_[other]}`} labels={rcLabels(lang, d, d.setRoute)} />}</dd>
      </dl>
      {access.events.length === 0 ? <p className="muted small">{d.noEvents}</p> : (
        <ol className="small">
          {access.events.map((e) => (
            <li key={e.id}>{e.occurred_on} · <strong>{d.stage_[e.stage]}</strong>{e.evidence ? ` · ${d.evidence}: ${e.evidence}` : ""}{e.note ? ` · ${e.note}` : ""}{e.recorded_by_name ? ` · ${d.by} ${e.recorded_by_name}` : ""}</li>
          ))}
        </ol>
      )}
      <h3>{d.transaction}</h3>
      <p className="small">{access.transaction.map((t) => `${d.txn_[t.stage]} ${t.events}`).join(" → ")}</p>
      {write && (
        <ActionForm endpoint={`/api/v1/org/cases/${caseId}/access`} labels={rcLabels(lang, d, d.record)} title={d.record} fields={[
          { name: "stage", label: d.stage, type: "select", options: ACCESS_STAGES.map((s) => [s, d.stage_[s]] as [string, string]) },
          { name: "occurredOn", label: d.occurredOn, type: "text", required: true, placeholder: "2026-12-08", defaultValue: new Date().toISOString().slice(0, 10) },
          { name: "evidence", label: d.evidence, type: "textarea" }, { name: "note", label: d.note, type: "text" },
        ]} />
      )}
    </section>
  );
}
