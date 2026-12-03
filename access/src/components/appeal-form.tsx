"use client";
import { useState } from "react";
import type { Dict, Lang } from "@/lib/i18n";
import type { AppealType } from "@/lib/appeal/templates";
import { api, errorText } from "@/lib/client-api";

type Resp = { text: string; ai: string; masked?: number };

export function AppealForm({ lang, t, common, referrals, aiEnabled }: {
  lang: Lang;
  t: Dict["appeal"];
  common: Dict["common"];
  referrals: { name: string; url: string }[];
  aiEnabled: boolean;
}) {
  const [type, setType] = useState<AppealType>("reason_inquiry");
  const [f, setF] = useState({ recipient: "", applicationDate: "", refusalDate: "", property: "", facts: "", alternatives: "", requestedBy: "" });
  const [polish, setPolish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Resp | null>(null);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setCopied(false);
    const fields = Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim() !== ""));
    const r = await api<Resp>("/api/v1/appeal/draft", { body: { lang, type, polish: aiEnabled && polish, fields: { recipient: f.recipient, ...fields } } });
    setBusy(false);
    if (r.ok) setOut(r.data);
    else setErr(errorText(r, common));
  }

  const aiNote = out && out.ai === "unavailable" ? t.aiUnavailable : out?.ai === "refused" ? t.aiRefused : out?.ai === "failed" ? t.aiFailed : "";

  return (
    <>
      <form onSubmit={submit} className="card no-print">
        <label className="field">
          <span>{t.typeLabel}</span>
          <select value={type} onChange={(e) => setType(e.target.value as AppealType)}>
            {Object.entries(t.types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <p className="notice small">{t.piiWarning}</p>
        <label className="field"><span>{t.fields.recipient}</span><input type="text" maxLength={200} value={f.recipient} onChange={(e) => set("recipient", e.target.value)} /></label>
        <div className="grid grid-2">
          <label className="field"><span>{t.fields.applicationDate}</span><input type="date" value={f.applicationDate} onChange={(e) => set("applicationDate", e.target.value)} /></label>
          <label className="field"><span>{t.fields.refusalDate}</span><input type="date" value={f.refusalDate} onChange={(e) => set("refusalDate", e.target.value)} /></label>
        </div>
        <label className="field"><span>{t.fields.property}</span><input type="text" maxLength={200} value={f.property} onChange={(e) => set("property", e.target.value)} /></label>
        <label className="field"><span>{t.fields.facts}</span><textarea maxLength={3000} value={f.facts} onChange={(e) => set("facts", e.target.value)} /></label>
        {(type === "alternative_documents" || type === "re_review" || type === "credit_correction") && (
          <label className="field"><span>{t.fields.alternatives}</span><textarea maxLength={1500} value={f.alternatives} onChange={(e) => set("alternatives", e.target.value)} /></label>
        )}
        <label className="field"><span>{t.fields.requestedBy}</span><input type="date" value={f.requestedBy} onChange={(e) => set("requestedBy", e.target.value)} /></label>
        {aiEnabled ? (
          <label className="check"><input type="checkbox" checked={polish} onChange={(e) => setPolish(e.target.checked)} /><span>{t.polish}<br /><span className="small muted">{t.polishNote}</span></span></label>
        ) : (
          <p className="small muted">{t.polish}: {t.aiUnavailable}</p>
        )}
        <button className="btn" disabled={busy}>{busy ? common.loading : t.generate}</button>
        {err && <p className="error-text" role="alert">{err}</p>}
      </form>

      {out && (
        <section aria-live="polite">
          <h2>{t.result}</h2>
          {aiNote && <p className="notice warn small">{aiNote}</p>}
          <div className="letter">{out.text}</div>
          <div className="row no-print" style={{ marginTop: 10 }}>
            <button className="btn secondary" onClick={async () => { await navigator.clipboard.writeText(out.text); setCopied(true); }}>{copied ? t.copied : t.copy}</button>
            <button className="btn ghost" onClick={() => window.print()}>{lang === "ja" ? "印刷" : "Print"}</button>
          </div>
        </section>
      )}

      <h2>{t.checklist}</h2>
      <ul>{t.checklists[type].map((c) => <li key={c}>{c}</li>)}</ul>
      <h2>{t.referrals}</h2>
      <ul>{referrals.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer">{r.name} ↗</a></li>)}</ul>
    </>
  );
}
