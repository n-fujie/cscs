"use client";
import { useMemo, useState } from "react";
import type { Lang, Dict } from "@/lib/i18n";
import { matchSources, type HousingSource, type Situation } from "@/lib/housing/sources";

export function HousingFinder({ lang, sources, t, common, lastChecked }: {
  lang: Lang;
  sources: HousingSource[];
  t: Dict["housing"];
  common: { source: string; lastChecked: string; openLink: string };
  lastChecked: string;
}) {
  const [sel, setSel] = useState<Situation[]>([]);
  const shown = useMemo(() => matchSources(sel, sources), [sel, sources]);
  const toggle = (s: Situation) => setSel((v) => (v.includes(s) ? v.filter((x) => x !== s) : [...v, s]));
  const showGuarantorNote = sel.some((s) => s === "no_guarantor" || s === "refused_guarantor");
  return (
    <>
      <fieldset style={{ border: 0, padding: 0, margin: "20px 0" }}>
        <legend style={{ fontWeight: 600, marginBottom: 8 }}>{t.situationLabel}</legend>
        <div className="chips">
          {(Object.keys(t.situations) as Situation[]).map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={sel.includes(s)} onClick={() => toggle(s)}>{t.situations[s]}</button>
          ))}
          {sel.length > 0 && <button type="button" className="chip" onClick={() => setSel([])}>{t.showAll}</button>}
        </div>
      </fieldset>
      <p className="muted small" aria-live="polite">{shown.length} {t.results} · {common.lastChecked}: {lastChecked}</p>
      {showGuarantorNote && <p className="notice warn small">{t.guarantorFreeNote}</p>}
      <ul className="list-plain">
        {shown.map((s) => (
          <li key={s.id}>
            <div className="spread">
              <strong>{s.name[lang]}</strong>
              <span className="badge soft">{t.categories[s.category]}</span>
            </div>
            <p style={{ margin: "6px 0" }}><span className="muted small">{t.whatItIs}: </span>{s.what[lang]}</p>
            <p style={{ margin: "6px 0" }}><span className="muted small">{t.whoFor}: </span>{s.whoFor[lang]}</p>
            <p className="small muted" style={{ margin: "6px 0" }}>{common.source}: {s.publisher[lang]} · {common.lastChecked}: {s.lastChecked}</p>
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="btn sm secondary">{common.openLink} ↗</a>
          </li>
        ))}
      </ul>
      <p className="notice small">{t.noGuarantee}</p>
    </>
  );
}
