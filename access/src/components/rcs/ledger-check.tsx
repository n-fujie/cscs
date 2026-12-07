"use client";
import { useState } from "react";
import { api } from "@/lib/client-api";

type Report = { entries: number; chainIntact: boolean; brokenAtSeq: number | null; recordsChecked: number; mismatches: { type: string; id: string; reason: string }[]; head: string; checkedAt: string };

export function LedgerCheck({ t }: { t: { check: string; intact: string; broken: string; mismatches: string; none: string; busy: string; error: string } }) {
  const [r, setR] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="card">
      <button className="btn secondary" disabled={busy} onClick={async () => {
        setBusy(true); setErr("");
        const x = await api<Report>("/api/v1/rcs/ledger/verify");
        setBusy(false);
        if (x.ok) setR(x.data); else setErr(t.error);
      }}>{busy ? t.busy : t.check}</button>
      {err && <p className="error-text">{err}</p>}
      {r && (
        <div role="status">
          <p className={r.chainIntact && !r.mismatches.length ? "notice good" : "notice bad"}>
            <strong>{r.chainIntact ? t.intact : `${t.broken} (#${r.brokenAtSeq})`}</strong> · {r.entries} entries · {r.recordsChecked} records
          </p>
          <p className="small">{t.mismatches}: {r.mismatches.length ? "" : t.none}</p>
          {r.mismatches.length > 0 && <ul className="small">{r.mismatches.map((m) => <li key={m.type + m.id}>{m.type} {m.id} — {m.reason}</li>)}</ul>}
          <p className="mono">head {r.head}</p>
        </div>
      )}
    </div>
  );
}
