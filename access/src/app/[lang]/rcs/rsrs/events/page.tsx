import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { label, labels, opts, rcsLang, when } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { RsNav } from "@/components/rsrs/rs-nav";
import { rsDict, rsLabels } from "@/lib/rsrs/i18n";
import { listEvents, listProblems } from "@/lib/rsrs/store";
import { EVENT_KINDS, EVENT_RULES } from "@/lib/rsrs/core";

type Row = Record<string, any>;

async function Events({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = rsDict(lang);
  const [events, problems] = await Promise.all([listEvents(), listProblems()]);
  return (
    <>
      <h1>{d.nav.events}</h1>
      <RsNav lang={lang} d={d} active="events" />
      <p>{d.eventsIntro}</p>
      {EVENT_KINDS.map((k) => {
        const req = EVENT_RULES[k].requires;
        const mine = events.filter((e: Row) => e.kind === k);
        return (
          <section key={k} className="card">
            <h2>{d.ek_[k]}</h2>
            <p className="small">{d.rule[k]}</p>
            <p className="small muted">{d.requires}: {req.map((f) => label(d.fld_, f)).join(", ")}, {d.evidence}</p>
            {mine.length > 0 && <ul className="small">{mine.map((e: Row) => (
              <li key={e.id}>{when(e.created_at, lang)}{e.problem && <> · {e.problem}</>} · {Object.entries(e.fields as Record<string, string>).map(([f, v]) => `${label(d.fld_, f)}: ${v}`).join(" · ")} · {d.evidence}: {e.evidence} · @{e.recorded_by}</li>
            ))}</ul>}
            <ActionForm compact endpoint="/api/v1/rsrs/events" fixed={{ kind: k }} group={{ fields: req }} labels={rsLabels(labels(t), d, d.record)} fields={[
              ...req.map((f) => ({ name: f, label: label(d.fld_, f), type: "text" as const, required: true })),
              { name: "evidence", label: d.evidence, type: "text", required: true },
              { name: "problemId", label: d.problem, type: "select", options: [["", "—"], ...problems.map((p: Row) => [p.id, `${p.code} · ${p.title}`] as [string, string])] },
              { name: "dataKind", label: d.dataKind, type: "select", options: opts(d.dk_) },
            ]} />
          </section>
        );
      })}
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Events params={params} /></Suspense>;
}
