import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { RsNav } from "@/components/rsrs/rs-nav";
import { rsDict, rsLabels } from "@/lib/rsrs/i18n";
import { listContracts } from "@/lib/rsrs/store";
import { FLOORS } from "@/lib/rsrs/core";

type Row = Record<string, any>;

async function Standards({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const d = rsDict(lang);
  const L = (s?: string) => rsLabels(labels(t), d, s);
  const contracts = await listContracts();
  const side = (prefix: string) => [
    { name: `${prefix}Backlog`, label: `${prefix === "i" ? d.incumbent : d.successor}: ${d.backlog}`, type: "number" as const, min: 0, required: true },
    { name: `${prefix}Verified`, label: `${prefix === "i" ? d.incumbent : d.successor}: ${d.verified}`, type: "number" as const, min: 0, required: true },
    { name: `${prefix}Rights`, label: `${prefix === "i" ? d.incumbent : d.successor}: ${d.rightsViolations}`, type: "number" as const, min: 0, required: true },
  ];
  return (
    <>
      <h1>{d.nav.standards}</h1>
      <RsNav lang={lang} d={d} active="standards" />
      <p>{d.stdIntro}</p>
      {contracts.length === 0 && <p className="muted">{d.none}</p>}
      {contracts.map((k: Row) => {
        const open = ["trial", "proposed"].includes(k.status);
        const cv = k.cross_version as Row | null;
        return (
          <section key={k.id} className="card">
            <h2>{k.code} {d.version}{k.version} <span className="state">{label(d.kst_, k.status)}</span></h2>
            <p className="small">{label(d.pol_, k.policy)} · {d.trialUntil} {when(k.trial_until, lang)} · @{k.created_by_handle}</p>
            <p className="small">{d.criteria}: {k.criteria} · {d.evidence}: {k.evidence} · {d.affected}: {k.affected} · {d.resourceConsequences}: {k.resource_consequences}</p>
            {cv && <p className="small">{d.crossVersion} ({cv.workload}): {d.incumbent} {cv.incumbent.backlog}/{cv.incumbent.verified}/{cv.incumbent.rightsViolations} → {d.successor} {cv.successor.backlog}/{cv.successor.verified}/{cv.successor.rightsViolations} <span className="muted">({d.backlog}/{d.verified}/{d.rightsViolations})</span></p>}
            {k.probe && <p className="small">{d.probe}: <span className="state">{label(d.pv_, k.probe.verdict)}</span> · {d.witness}: {k.probe.witness} · {k.probe.note}</p>}
            <p className="small">{d.floors}: {(k.floors as string[]).map((f) => label(d.fl_, f)).join(", ") || "—"}{k.lost_capacities && <> · {d.lostCapacities}: {k.lost_capacities}</>}</p>
            {open && k.readiness.length > 0 && <p className="small"><strong>{d.blockers}</strong>: {(k.readiness as string[]).map((b) => label(d.blk_, b)).join("; ")}</p>}
            {k.closing_reason && <p className="small">{k.closing_reason}</p>}
            {open && <>
              <ActionForm compact endpoint={`/api/v1/rsrs/contracts/${k.id}`} fixed={{ action: "cross_version" }} nest={{ incumbent: ["iBacklog", "iVerified", "iRights"], successor: ["sBacklog", "sVerified", "sRights"] }}
                labels={L(d.crossVersion)} fields={[{ name: "workload", label: d.workload, type: "text", required: true }, ...side("i"), ...side("s")]} />
              {k.created_by !== me.id && <ActionForm compact endpoint={`/api/v1/rsrs/contracts/${k.id}`} fixed={{ action: "probe" }} labels={L(d.probe)} fields={[
                { name: "witness", label: d.witness, type: "text", required: true }, { name: "witnessed", label: d.witnessed, type: "checkbox", defaultValue: true },
                { name: "requestRecognised", label: d.requestRecognised, type: "checkbox" }, { name: "challengeChangedSelection", label: d.challengeChangedSelection, type: "checkbox" },
                { name: "recordAvailable", label: d.recordAvailable, type: "checkbox" }, { name: "note", label: d.note, type: "text", required: true }]} />}
              <ActionForm compact endpoint={`/api/v1/rsrs/contracts/${k.id}`} fixed={{ action: "floors" }} labels={L(d.floors)} fields={[
                { name: "floors", label: d.floors, type: "multi", options: FLOORS.map((f) => [f, d.fl_[f]] as [string, string]) }, { name: "lostCapacities", label: d.lostCapacities, type: "text", required: true }]} />
              <ActionForm compact endpoint={`/api/v1/rsrs/contracts/${k.id}`} fixed={{ action: "adopt" }} labels={L(d.adopt)} fields={[{ name: "proposalId", label: d.proposalId, type: "text", required: true }]} />
              <ActionForm compact danger endpoint={`/api/v1/rsrs/contracts/${k.id}`} fixed={{ action: "reject" }} labels={L(d.reject)} fields={[{ name: "reason", label: d.reason, type: "text", required: true }]} />
            </>}
          </section>
        );
      })}
      <ActionForm endpoint="/api/v1/rsrs/contracts" labels={L(d.propose)} title={d.propose} fields={[
        { name: "code", label: d.code, type: "text", required: true, placeholder: "RS-STD" }, { name: "policy", label: d.policy, type: "select", options: opts(d.pol_) },
        { name: "criteria", label: d.criteria, type: "textarea", required: true }, { name: "evidence", label: d.evidence, type: "textarea", required: true },
        { name: "affected", label: d.affected, type: "text", required: true }, { name: "resourceConsequences", label: d.resourceConsequences, type: "text", required: true },
        { name: "trialDays", label: d.trialDays, type: "number", min: 1, max: 90, defaultValue: "14" },
      ]} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Standards params={params} /></Suspense>;
}
