"use client";
import { useState } from "react";
import type { Dict } from "@/lib/i18n";
import { api, errorText } from "@/lib/client-api";
import { randomToken } from "@/lib/format";

export function ReportForm({ t, common }: { t: Dict["governance"]; common: Dict["common"] }) {
  const [kind, setKind] = useState("repeated_refusal");
  const [area, setArea] = useState("");
  const [body, setBody] = useState("");
  const [token] = useState(() => (typeof window === "undefined" ? "" : randomToken()));
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (body.trim().length < 10) return setErr(common.errorValidation);
    setState("busy");
    const r = await api("/api/v1/reports", { body: { token: token || randomToken(), kind, area: area || null, body } });
    if (r.ok || (r.status === 409 && r.error === "duplicate")) setState("done");
    else {
      setState("idle");
      setErr(errorText(r, common));
    }
  }

  if (state === "done") return <p className="notice good">{t.thanks}</p>;
  return (
    <form onSubmit={submit} className="card">
      <label className="field">
        <span>{t.kind}</span>
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {Object.entries(t.kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="field"><span>{t.area} ({common.optional})</span><input type="text" maxLength={40} value={area} onChange={(e) => setArea(e.target.value)} /></label>
      <label className="field">
        <span>{t.body} ({common.required})</span>
        <textarea maxLength={2000} minLength={10} required value={body} onChange={(e) => setBody(e.target.value)} />
        <span className="small muted">{t.bodyHint}</span>
      </label>
      <button className="btn" disabled={state === "busy"}>{state === "busy" ? common.loading : common.submit}</button>
      {err && <p className="error-text" role="alert">{err}</p>}
    </form>
  );
}
