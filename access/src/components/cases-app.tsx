"use client";
import { useEffect, useMemo, useState } from "react";
import type { Dict, Lang } from "@/lib/i18n";
import { emptyRecord, load, recordErrors, save, type LocalData, type LocalRecord } from "@/lib/local/store";
import { CLOCK_OF, isIsoDate, type DeadlineKind } from "@/lib/clocks";
import { ClocksView } from "./clocks-view";

type Props = { lang: Lang; t: Dict["cases"]; clocksT: Dict["clocks"]; common: Dict["common"] };

export function CasesApp({ t, clocksT, common }: Props) {
  const [data, setData] = useState<LocalData | null>(null);
  const [editing, setEditing] = useState<LocalRecord | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => setData(load()), []);

  const allDeadlines = useMemo(() => (data?.records ?? []).flatMap((r) => r.deadlines), [data]);

  function persist(next: LocalData, note = common.saved) {
    save(next);
    setData(next);
    setMsg(note);
  }

  function upsert(rec: LocalRecord) {
    if (!data) return;
    const updated = { ...rec, updatedAt: new Date().toISOString() };
    const exists = data.records.some((r) => r.id === rec.id);
    persist({ ...data, records: exists ? data.records.map((r) => (r.id === rec.id ? updated : r)) : [updated, ...data.records] });
  }

  function remove(id: string) {
    if (!data || !window.confirm(t.confirmDelete)) return;
    persist({ ...data, records: data.records.filter((r) => r.id !== id) }, common.deleted);
    setEditing(null);
  }

  if (!data) return <p className="muted">{common.loading}</p>;

  return (
    <>
      <ClocksView deadlines={allDeadlines} t={clocksT} kindLabels={t.deadlineKinds} />
      <div className="spread" style={{ marginTop: 32 }}>
        <h2 style={{ margin: 0 }}>{t.title}</h2>
        {!editing && <button className="btn" onClick={() => setEditing(emptyRecord())}>{t.newRecord}</button>}
      </div>
      <p aria-live="polite" className="small muted">{msg}</p>
      {editing && (
        <RecordEditor
          key={editing.id}
          initial={editing}
          t={t}
          common={common}
          clockNames={{ credit: clocksT.credit[0], system: clocksT.system[0], bodily: clocksT.bodily[0] }}
          onSave={(r) => { upsert(r); setEditing(null); }}
          onCancel={() => setEditing(null)}
          onDelete={data.records.some((r) => r.id === editing.id) ? () => remove(editing.id) : undefined}
        />
      )}
      {!editing && data.records.length === 0 && <p className="muted">{t.empty}</p>}
      {!editing && (
        <ul className="list-plain">
          {data.records.map((r) => (
            <li key={r.id}>
              <div className="spread">
                <strong>{r.label || r.screeningBody || r.appliedOn || "—"}</strong>
                <button className="btn sm ghost" onClick={() => setEditing(r)}>{common.edit}</button>
              </div>
              <div className="small muted">
                {t.fields.appliedOn}: {r.appliedOn || "—"} · {t.fields.refusedOn}: {r.refusedOn || "—"} · {t.fields.reasonStatus}: {t.reasonStatus[r.reasonStatus]}
              </div>
              <RecordStatus r={r} t={t} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function RecordStatus({ r, t }: { r: LocalRecord; t: Dict["cases"] }) {
  if (r.movedInOn) return <p className="notice good small">{t.housed} ({r.movedInOn})</p>;
  if (r.correction === "corrected") return <p className="notice warn small">{t.correctedNotHoused}</p>;
  return null;
}

function RecordEditor({ initial, t, common, clockNames, onSave, onCancel, onDelete }: {
  initial: LocalRecord;
  clockNames: Record<"credit" | "system" | "bodily", string>;
  t: Dict["cases"];
  common: Dict["common"];
  onSave: (r: LocalRecord) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [r, setR] = useState<LocalRecord>(initial);
  const [dl, setDl] = useState<{ kind: DeadlineKind; dueOn: string }>({ kind: "eviction", dueOn: "" });
  const [dlError, setDlError] = useState("");
  const errors = recordErrors(r);
  const set = <K extends keyof LocalRecord>(k: K, v: LocalRecord[K]) => setR((x) => ({ ...x, [k]: v }));

  function addDeadline() {
    if (!isIsoDate(dl.dueOn)) return setDlError(t.invalidDate);
    setDlError("");
    setR((x) => ({ ...x, deadlines: [...x.deadlines, { id: crypto.randomUUID(), kind: dl.kind, dueOn: dl.dueOn, outcome: "pending" }] }));
    setDl({ ...dl, dueOn: "" });
  }

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (errors.length === 0) onSave(r);
      }}
    >
      <label className="field"><span>{t.fields.label}</span><input type="text" maxLength={200} value={r.label} onChange={(e) => set("label", e.target.value)} /></label>
      <label className="field"><span>{t.fields.screeningBody}</span><input type="text" maxLength={200} value={r.screeningBody} onChange={(e) => set("screeningBody", e.target.value)} /></label>
      <div className="grid grid-2">
        <label className="field"><span>{t.fields.appliedOn}</span><input type="date" value={r.appliedOn} onChange={(e) => set("appliedOn", e.target.value)} /></label>
        <label className="field">
          <span>{t.fields.refusedOn}</span>
          <input type="date" value={r.refusedOn} aria-invalid={errors.includes("dateOrder")} onChange={(e) => set("refusedOn", e.target.value)} />
          {errors.includes("dateOrder") && <span className="error-text" role="alert">{t.dateOrder}</span>}
        </label>
      </div>
      <label className="field">
        <span>{t.fields.reasonStatus}</span>
        <select value={r.reasonStatus} onChange={(e) => set("reasonStatus", e.target.value as LocalRecord["reasonStatus"])}>
          {Object.entries(t.reasonStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {r.reasonStatus === "stated" ? (
        <label className="field"><span>{t.fields.reasonText}</span><textarea maxLength={1000} value={r.reasonText} onChange={(e) => set("reasonText", e.target.value)} /></label>
      ) : (
        <p className="muted small">{t.reasonUnknownNote}</p>
      )}
      <label className="field"><span>{t.fields.documents}</span><textarea maxLength={1000} value={r.documents} onChange={(e) => set("documents", e.target.value)} /></label>
      <div className="grid grid-2">
        <label className="field">
          <span>{t.fields.reReview}</span>
          <select value={r.reReview} onChange={(e) => set("reReview", e.target.value as LocalRecord["reReview"])}>
            {Object.entries(t.reReview).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t.fields.correction}</span>
          <select value={r.correction} onChange={(e) => set("correction", e.target.value as LocalRecord["correction"])}>
            {Object.entries(t.correction).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      <label className="field"><span>{t.fields.movedInOn}</span><input type="date" value={r.movedInOn} onChange={(e) => set("movedInOn", e.target.value)} /></label>
      {r.correction === "corrected" && !r.movedInOn && <p className="notice warn small">{t.correctedNotHoused}</p>}

      <h3>{t.deadlines}</h3>
      <ul className="list-plain">
        {r.deadlines.map((d) => (
          <li key={d.id} className="spread">
            <span>{t.deadlineKinds[d.kind]} · {d.dueOn} <span className="badge soft">{clockNames[CLOCK_OF[d.kind]]}</span> <span className="badge soft">{t.outcome[d.outcome]}</span></span>
            <span className="row">
              <button type="button" className="btn sm ghost" onClick={() => setR((x) => ({ ...x, deadlines: x.deadlines.map((y) => (y.id === d.id ? { ...y, outcome: "met" } : y)) }))}>{t.markMet}</button>
              <button type="button" className="btn sm ghost" onClick={() => setR((x) => ({ ...x, deadlines: x.deadlines.map((y) => (y.id === d.id ? { ...y, outcome: "missed" } : y)) }))}>{t.markMissed}</button>
              <button type="button" className="btn sm danger" aria-label={common.delete} onClick={() => setR((x) => ({ ...x, deadlines: x.deadlines.filter((y) => y.id !== d.id) }))}>×</button>
            </span>
          </li>
        ))}
      </ul>
      <div className="grid grid-2" style={{ alignItems: "end" }}>
        <label className="field">
          <span>{t.addDeadline}</span>
          <select value={dl.kind} onChange={(e) => setDl({ ...dl, kind: e.target.value as DeadlineKind })}>
            {Object.entries(t.deadlineKinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t.dueOn}</span>
          <input type="date" value={dl.dueOn} onChange={(e) => setDl({ ...dl, dueOn: e.target.value })} />
          {dlError && <span className="error-text" role="alert">{dlError}</span>}
        </label>
      </div>
      <button type="button" className="btn secondary sm" onClick={addDeadline}>{common.add}</button>

      <label className="field"><span>{t.fields.notes}</span><textarea maxLength={4000} value={r.notes} onChange={(e) => set("notes", e.target.value)} /></label>
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn" type="submit" disabled={errors.length > 0}>{common.save}</button>
        <button className="btn ghost" type="button" onClick={onCancel}>{common.cancel}</button>
        {onDelete && <button className="btn danger" type="button" onClick={onDelete}>{common.delete}</button>}
      </div>
    </form>
  );
}
