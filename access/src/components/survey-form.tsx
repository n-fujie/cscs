"use client";
import { useEffect, useState } from "react";
import type { Dict } from "@/lib/i18n";
import { api, errorText } from "@/lib/client-api";
import { randomToken } from "@/lib/format";
import { load, save } from "@/lib/local/store";

const TOKEN_KEY = "cscs-access:survey-token";

export function SurveyForm({ t, common }: { t: Dict["survey"]; common: Dict["common"] }) {
  const [a, setA] = useState({ refusalCount: -1, reasonGiven: -1, factors: [] as number[], outcome: -1, unnecessaryDocs: -1, area: "" });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "already">("idle");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (load().surveyDone) setState("already");
  }, []);

  const complete = a.refusalCount >= 0 && a.reasonGiven >= 0 && a.outcome >= 0 && a.unnecessaryDocs >= 0 && consent;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!complete) return setErr(common.errorValidation);
    setState("busy");
    // The token only prevents double submission from this device; it identifies no one.
    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      token = randomToken();
      localStorage.setItem(TOKEN_KEY, token);
    }
    const r = await api("/api/v1/survey", { body: { token, consent: true, answers: { ...a, area: a.area || null } } });
    if (r.ok || (r.status === 409 && r.error === "duplicate")) {
      save({ ...load(), surveyDone: true });
      setState(r.ok ? "done" : "already");
    } else {
      setState("idle");
      setErr(errorText(r, common));
    }
  }

  if (state === "done") return <p className="notice good">{t.thanks}</p>;
  if (state === "already") return <p className="notice">{t.already}</p>;

  const radio = (key: "refusalCount" | "reasonGiven" | "outcome" | "unnecessaryDocs") => (
    <fieldset style={{ border: 0, padding: 0, margin: "18px 0" }}>
      <legend style={{ fontWeight: 600 }}>{t.q[key]} <span className="small muted">({common.required})</span></legend>
      <div className="chips" style={{ marginTop: 8 }}>
        {t.a[key].map((label, i) => (
          <button key={label} type="button" className="chip" aria-pressed={a[key] === i} onClick={() => setA({ ...a, [key]: i })}>{label}</button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <form onSubmit={submit} className="card">
      {radio("refusalCount")}
      {radio("reasonGiven")}
      <fieldset style={{ border: 0, padding: 0, margin: "18px 0" }}>
        <legend style={{ fontWeight: 600 }}>{t.q.factors}</legend>
        <div className="chips" style={{ marginTop: 8 }}>
          {t.a.factors.map((label, i) => (
            <button key={label} type="button" className="chip" aria-pressed={a.factors.includes(i)}
              onClick={() => setA({ ...a, factors: a.factors.includes(i) ? a.factors.filter((x) => x !== i) : [...a.factors, i] })}>{label}</button>
          ))}
        </div>
      </fieldset>
      {radio("outcome")}
      {radio("unnecessaryDocs")}
      <label className="field"><span>{t.q.area}</span><input type="text" maxLength={40} value={a.area} onChange={(e) => setA({ ...a, area: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t.consent}</span></label>
      <button className="btn" disabled={state === "busy" || !complete}>{state === "busy" ? common.loading : common.submit}</button>
      {err && <p className="error-text" role="alert">{err}</p>}
    </form>
  );
}
