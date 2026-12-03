"use client";
import { useEffect, useRef, useState } from "react";
import type { Dict } from "@/lib/i18n";
import { clearAll, load, loadPrefs, sanitize, save, savePrefs, type Prefs } from "@/lib/local/store";

export function SettingsPanel({ t, common }: { t: Dict["settings"]; common: Dict["common"] }) {
  const [prefs, setPrefs] = useState<Prefs>({});
  const [count, setCount] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPrefs(loadPrefs());
    setCount(load().records.length);
  }, []);

  function update(p: Prefs) {
    const next = { ...prefs, ...p };
    setPrefs(next);
    savePrefs(next);
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(load(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cscs-access-records-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importData(file: File) {
    try {
      const parsed = sanitize(JSON.parse(await file.text()));
      if (!parsed) return setMsg(t.importError);
      save(parsed);
      setCount(parsed.records.length);
      setMsg(t.imported);
    } catch {
      setMsg(t.importError);
    }
  }

  function deleteAll() {
    if (!window.confirm(t.confirmDeleteAll)) return;
    clearAll();
    setCount(0);
    setMsg(common.deleted);
  }

  return (
    <>
      <h2>{t.theme}</h2>
      <div className="chips" role="group" aria-label={t.theme}>
        {(["system", "light", "dark"] as const).map((v) => (
          <button key={v} type="button" className="chip" aria-pressed={(prefs.theme ?? "system") === v} onClick={() => update({ theme: v })}>{t.themes[v]}</button>
        ))}
      </div>
      <h2>{t.textSize}</h2>
      <div className="chips" role="group" aria-label={t.textSize}>
        {(["normal", "large"] as const).map((v) => (
          <button key={v} type="button" className="chip" aria-pressed={(prefs.text ?? "normal") === v} onClick={() => update({ text: v })}>{t.textSizes[v]}</button>
        ))}
      </div>
      <h2>{t.data}</h2>
      <p className="muted small">{count === null ? common.loading : `${count}`}</p>
      <div className="row">
        <button className="btn secondary" onClick={exportData}>{t.export}</button>
        <button className="btn secondary" onClick={() => fileRef.current?.click()}>{t.import}</button>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
        <button className="btn danger" onClick={deleteAll}>{t.deleteAll}</button>
      </div>
      <p aria-live="polite" className="small">{msg}</p>
    </>
  );
}
