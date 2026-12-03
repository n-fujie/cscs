"use client";
import { useState } from "react";
import type { Dict } from "@/lib/i18n";
import { api, errorText } from "@/lib/client-api";
import { randomToken } from "@/lib/format";

export function DemoRequestForm({ t, common }: { t: Dict["institutional"]; common: Dict["common"] }) {
  const [f, setF] = useState({ orgName: "", orgType: "housing_support", contactName: "", contactEmail: "", message: "" });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState("");
  const [token] = useState(() => (typeof window === "undefined" ? "" : randomToken()));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) return setErr(common.errorValidation);
    setState("busy");
    const r = await api("/api/v1/demo-requests", { body: { ...f, message: f.message || null, consent: true, token: token || randomToken() } });
    if (r.ok || (r.status === 409 && r.error === "duplicate")) setState("done");
    else {
      setState("idle");
      setErr(errorText(r, common));
    }
  }

  if (state === "done") return <p className="notice good">{t.thanks}</p>;
  return (
    <form className="card" onSubmit={submit}>
      <label className="field"><span>{t.form.orgName} ({common.required})</span><input type="text" required maxLength={200} value={f.orgName} onChange={(e) => setF({ ...f, orgName: e.target.value })} /></label>
      <label className="field">
        <span>{t.form.orgType}</span>
        <select value={f.orgType} onChange={(e) => setF({ ...f, orgType: e.target.value })}>
          {Object.entries(t.orgTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="field"><span>{t.form.contactName} ({common.required})</span><input type="text" required maxLength={100} value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} /></label>
      <label className="field"><span>{t.form.contactEmail} ({common.required})</span><input type="email" required maxLength={254} value={f.contactEmail} onChange={(e) => setF({ ...f, contactEmail: e.target.value })} /></label>
      <label className="field"><span>{t.form.message}</span><textarea maxLength={2000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t.form.consent}</span></label>
      <button className="btn" disabled={state === "busy" || !consent}>{state === "busy" ? common.loading : common.submit}</button>
      {err && <p className="error-text" role="alert">{err}</p>}
    </form>
  );
}
