"use client";
import { useState } from "react";
import { api } from "@/lib/client-api";
import { sha256File } from "./action-form";

type T = { title: string; hint: string; hashing: string; match: string; noMatch: string; error: string };

/** Hashes a file locally and asks only whether that hash matches a registered version. */
export function HashCheck({ workId, t }: { workId: string; t: T }) {
  const [state, setState] = useState<{ busy?: boolean; hash?: string; match?: boolean; meaning?: string; err?: string }>({});
  return (
    <div className="card">
      <h3 className="rcs-form-title">{t.title}</h3>
      <label className="field"><span>{t.hint}</span>
        <input type="file" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setState({ busy: true });
          const hash = await sha256File(f);
          const r = await api<{ match: boolean; meaning: string }>(`/api/v1/rcs/works/${workId}/check-hash`, { body: { sha256: hash } });
          setState(r.ok ? { hash, match: r.data.match, meaning: r.data.meaning } : { hash, err: t.error });
        }} />
      </label>
      {state.busy && <p className="small muted">{t.hashing}</p>}
      {state.hash && <p className="mono">{state.hash}</p>}
      {state.match !== undefined && <p className={state.match ? "notice good" : "notice bad"} role="status"><strong>{state.match ? t.match : t.noMatch}</strong> — {state.meaning}</p>}
      {state.err && <p className="error-text">{state.err}</p>}
    </div>
  );
}
