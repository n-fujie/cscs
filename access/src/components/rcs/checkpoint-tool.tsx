"use client";
import { useState } from "react";
import { api } from "@/lib/client-api";

type Cp = { seq: number; headHash: string; entries: number };
type T = { create: string; keep: string; verify: string; paste: string; consistent: string; inconsistent: string; busy: string; error: string };

/** Make a checkpoint to keep elsewhere; later paste it back to check the ledger still contains it. */
export function CheckpointTool({ t }: { t: T }) {
  const [made, setMade] = useState<string>("");
  const [text, setText] = useState("");
  const [res, setRes] = useState<{ consistent: boolean; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="card">
      <button className="btn secondary" disabled={busy} onClick={async () => {
        setBusy(true); setErr("");
        const r = await api<Cp>("/api/v1/rcs/ledger/checkpoints", { method: "POST", body: {} });
        setBusy(false);
        if (r.ok) setMade(JSON.stringify({ seq: r.data.seq, headHash: r.data.headHash, entries: r.data.entries })); else setErr(t.error);
      }}>{busy ? t.busy : t.create}</button>
      {made && <p className="notice small" role="status">{t.keep}<br /><code className="mono">{made}</code></p>}
      <label className="field"><span>{t.paste}</span><textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} /></label>
      <button className="btn secondary" disabled={busy || !text.trim()} onClick={async () => {
        setErr(""); setRes(null);
        let body: Cp;
        try { body = JSON.parse(text) as Cp; } catch { setErr(t.error); return; }
        setBusy(true);
        const r = await api<{ consistent: boolean; note: string }>("/api/v1/rcs/ledger/checkpoints/verify", { method: "POST", body });
        setBusy(false);
        if (r.ok) setRes(r.data); else setErr(t.error);
      }}>{t.verify}</button>
      {res && <p className={res.consistent ? "notice good small" : "notice bad small"} role="status"><strong>{res.consistent ? t.consistent : t.inconsistent}</strong></p>}
      {err && <p className="error-text small" role="alert">{err}</p>}
    </div>
  );
}
