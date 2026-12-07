"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client-api";

export type Field =
  | { name: string; label: string; type: "text" | "textarea" | "email" | "password" | "datetime"; required?: boolean; placeholder?: string; maxLength?: number; defaultValue?: string }
  | { name: string; label: string; type: "select"; options: [string, string][]; required?: boolean; defaultValue?: string }
  | { name: string; label: string; type: "checkbox"; defaultValue?: boolean }
  | { name: string; label: string; type: "number"; required?: boolean; min?: number; max?: number; step?: number; defaultValue?: string; placeholder?: string }
  | { name: string; label: string; type: "multi"; options: [string, string][]; defaultValue?: string[] }
  | { name: string; label: string; type: "hash"; hint: string; hashing: string; pasteLabel: string; fileNameField?: string; sizeField?: string };

export type FormLabels = { submit: string; busy: string; error: string; errors: Record<string, string> };

/** Lower-case hex SHA-256 of a file, computed in the browser. The file is never sent anywhere. */
export async function sha256File(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Props = {
  endpoint: string;
  method?: string;
  fields: Field[];
  labels: FormLabels;
  fixed?: Record<string, unknown>;
  /** Moves flat fields into nested objects, e.g. { version: ["sha256", "fileName", "byteSize"] }. */
  nest?: Record<string, string[]>;
  /** Collects the named fields into one object, leaving out blank ones; omitted entirely when all are blank. */
  group?: Record<string, string[]>;
  title?: string;
  compact?: boolean;
  done?: string;
  resetOnSuccess?: boolean;
  onDone?: (data: Record<string, unknown>) => void;
  render?: (data: Record<string, unknown>) => React.ReactNode;
  danger?: boolean;
};

function initial(fields: Field[]) {
  const v: Record<string, unknown> = {};
  for (const f of fields) v[f.name] = f.type === "multi" ? f.defaultValue ?? [] : f.type === "checkbox" ? f.defaultValue ?? false : "defaultValue" in f && f.defaultValue !== undefined ? f.defaultValue : f.type === "select" ? f.options[0]?.[0] ?? "" : "";
  return v;
}

export function ActionForm({ endpoint, method = "POST", fields, labels, fixed, nest, group, title, compact, done, resetOnSuccess = true, onDone, render, danger }: Props) {
  const router = useRouter();
  const [v, setV] = useState<Record<string, unknown>>(() => initial(fields));
  const [busy, setBusy] = useState(false);
  const [hashing, setHashing] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const set = (k: string, x: unknown) => setV((o) => ({ ...o, [k]: x }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const body: Record<string, unknown> = { ...fixed };
    for (const f of fields) {
      let x = v[f.name];
      if (f.type === "datetime" && typeof x === "string" && x) x = new Date(x).toISOString();
      if (x === "" && f.type !== "checkbox") x = null;
      if (f.type === "number" && typeof x === "string") x = Number(x);
      body[f.name] = x;
    }
    if (typeof body.byteSize === "string") body.byteSize = Number(body.byteSize);
    for (const [key, names] of Object.entries(nest ?? {})) {
      const inner = Object.fromEntries(names.map((n) => [n, body[n]]));
      for (const n of names) delete body[n];
      body[key] = inner[names[0]] ? inner : null;
    }
    for (const [key, names] of Object.entries(group ?? {})) {
      const inner = Object.fromEntries(names.filter((n) => body[n] !== null && body[n] !== undefined).map((n) => [n, body[n]]));
      for (const n of names) delete body[n];
      if (Object.keys(inner).length) body[key] = inner;
    }
    const r = await api(endpoint, { method, body });
    setBusy(false);
    if (r.ok) {
      setResult(r.data);
      if (resetOnSuccess) setV(initial(fields));
      onDone?.(r.data);
      router.refresh();
    } else {
      setErr(r.status === 0 ? labels.error : labels.errors[r.error] ?? `${labels.error} (${r.error})`);
    }
  }

  return (
    <form className={compact ? "rcs-inline" : "card"} onSubmit={submit}>
      {title && <h3 className="rcs-form-title">{title}</h3>}
      {fields.map((f) => {
        if (f.type === "checkbox") {
          return <label key={f.name} className="check"><input type="checkbox" checked={!!v[f.name]} onChange={(e) => set(f.name, e.target.checked)} /> {f.label}</label>;
        }
        if (f.type === "multi") {
          const cur = (v[f.name] as string[]) ?? [];
          return (
            <fieldset key={f.name} className="field rcs-multi"><legend>{f.label}</legend>
              {f.options.map(([val, lab]) => <label key={val} className="check"><input type="checkbox" checked={cur.includes(val)} onChange={(e) => set(f.name, e.target.checked ? [...cur, val] : cur.filter((c) => c !== val))} /> {lab}</label>)}
            </fieldset>
          );
        }
        if (f.type === "number") {
          return <label key={f.name} className="field"><span>{f.label}</span><input type="number" inputMode="numeric" value={String(v[f.name] ?? "")} required={f.required} min={f.min} max={f.max} step={f.step ?? 1} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} /></label>;
        }
        if (f.type === "select") {
          return <label key={f.name} className="field"><span>{f.label}</span><select value={String(v[f.name] ?? "")} required={f.required} onChange={(e) => set(f.name, e.target.value)}>{f.options.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}</select></label>;
        }
        if (f.type === "hash") {
          return (
            <div key={f.name} className="field rcs-hash">
              <span>{f.hint}</span>
              <input type="file" onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setHashing(true);
                const h = await sha256File(file);
                setHashing(false);
                setV((o) => ({ ...o, [f.name]: h, ...(f.fileNameField ? { [f.fileNameField]: file.name } : {}), ...(f.sizeField ? { [f.sizeField]: file.size } : {}) }));
              }} />
              {hashing && <span className="small muted">{f.hashing}</span>}
              <label className="small muted">{f.pasteLabel}<input type="text" className="mono" pattern="[0-9a-fA-F]{64}" value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value.trim())} /></label>
            </div>
          );
        }
        const common = { value: String(v[f.name] ?? ""), required: f.required, placeholder: f.placeholder, maxLength: f.maxLength, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(f.name, e.target.value) };
        return (
          <label key={f.name} className="field"><span>{f.label}</span>
            {f.type === "textarea" ? <textarea rows={3} {...common} /> : <input type={f.type === "datetime" ? "datetime-local" : f.type} {...common} />}
          </label>
        );
      })}
      <button className={danger ? "btn danger" : compact ? "btn sm secondary" : "btn"} disabled={busy || hashing}>{busy ? labels.busy : labels.submit}</button>
      {err && <p className="error-text" role="alert">{err}</p>}
      {result && done && <p className="notice good small" role="status">{done}</p>}
      {result && render?.(result)}
    </form>
  );
}

/** A single-button action, e.g. confirm, withdraw, request tally. */
export function ActionButton({ endpoint, body, label, labels, method = "POST" }: { endpoint: string; body: Record<string, unknown>; label: string; labels: FormLabels; method?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <span className="rcs-inline">
      <button className="btn sm secondary" disabled={busy} onClick={async () => {
        setBusy(true); setMsg("");
        const r = await api(endpoint, { method, body });
        setBusy(false);
        if (r.ok) router.refresh(); else setMsg(labels.errors[r.error] ?? `${labels.error} (${r.error})`);
      }}>{busy ? labels.busy : label}</button>
      {msg && <span className="error-text small" role="alert"> {msg}</span>}
    </span>
  );
}
