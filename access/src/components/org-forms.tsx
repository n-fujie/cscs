"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict, Lang } from "@/lib/i18n";
import { api } from "@/lib/client-api";
import { randomToken } from "@/lib/format";

type T = Dict["org"];
type C = Dict["common"];

function useMutate(t: T, c: C) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run(path: string, method: string, body: unknown, onOk?: (data: Record<string, unknown>) => void) {
    setBusy(true);
    setErr("");
    const r = await api(path, { method, body });
    setBusy(false);
    if (r.ok) {
      onOk?.(r.data);
      router.refresh();
      return true;
    }
    const map: Record<string, string> = {
      version_conflict: t.conflict,
      cap_exceeded: t.capError,
      idempotency_mismatch: t.duplicateError,
      duplicate: t.duplicateError,
      self_approval: t.selfApproval,
      forbidden: t.forbidden,
      not_found: t.notFound,
      constraint: t.legalStages.needsMoveIn,
      validation: c.errorValidation,
    };
    setErr(r.status === 0 ? c.errorNetwork : map[r.error] ?? c.errorGeneric);
    return false;
  }
  return { busy, err, run };
}

const Err = ({ e }: { e: string }) => (e ? <p className="error-text" role="alert">{e}</p> : null);

export function NewCaseForm({ t, c, cases }: { t: T; c: C; cases: Dict["cases"] }) {
  const [f, setF] = useState({ refCode: "", screeningBody: "", appliedOn: "", refusedOn: "", reasonStatus: "unknown", refusalReason: "", reReview: "unknown", appealType: "" });
  const m = useMutate(t, c);
  const dateOrder = f.appliedOn && f.refusedOn && f.refusedOn < f.appliedOn;
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      if (dateOrder) return;
      const body = { ...f, appliedOn: f.appliedOn || null, refusedOn: f.refusedOn || null, appealType: f.appealType || null, refusalReason: f.reasonStatus === "stated" ? f.refusalReason || null : null, screeningBody: f.screeningBody || null };
      if (await m.run("/api/v1/org/cases", "POST", body)) setF({ ...f, refCode: "", refusalReason: "" });
    }}>
      <div className="grid grid-2">
        <label className="field"><span>{t.refCode}</span><input type="text" required pattern="[A-Za-z0-9_-]+" maxLength={40} value={f.refCode} onChange={(e) => setF({ ...f, refCode: e.target.value })} /></label>
        <label className="field"><span>{cases.fields.screeningBody}</span><input type="text" maxLength={200} value={f.screeningBody} onChange={(e) => setF({ ...f, screeningBody: e.target.value })} /></label>
        <label className="field"><span>{cases.fields.appliedOn}</span><input type="date" value={f.appliedOn} onChange={(e) => setF({ ...f, appliedOn: e.target.value })} /></label>
        <label className="field"><span>{cases.fields.refusedOn}</span><input type="date" value={f.refusedOn} onChange={(e) => setF({ ...f, refusedOn: e.target.value })} />{dateOrder && <span className="error-text">{cases.dateOrder}</span>}</label>
        <label className="field"><span>{cases.fields.reasonStatus}</span>
          <select value={f.reasonStatus} onChange={(e) => setF({ ...f, reasonStatus: e.target.value })}>{Object.entries(cases.reasonStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="field"><span>{t.appealType}</span>
          <select value={f.appealType} onChange={(e) => setF({ ...f, appealType: e.target.value })}><option value="">—</option>{Object.entries(t.appealTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
      </div>
      {f.reasonStatus === "stated" ? (
        <label className="field"><span>{cases.fields.reasonText}</span><textarea maxLength={1000} value={f.refusalReason} onChange={(e) => setF({ ...f, refusalReason: e.target.value })} /></label>
      ) : <p className="small muted">{cases.reasonUnknownNote}</p>}
      <button className="btn" disabled={m.busy || !!dateOrder}>{t.newCase}</button>
      <Err e={m.err} />
    </form>
  );
}

type CaseLite = { id: string; version: number; status: string; correction_status: string; moved_in_on: string | null; retained_30: string; retained_90: string; appeal_type: string | null; reason_status: string };

export function CaseEditor({ t, c, cases, k }: { t: T; c: C; cases: Dict["cases"]; k: CaseLite }) {
  const [f, setF] = useState({ status: k.status, correctionStatus: k.correction_status, movedInOn: k.moved_in_on ?? "", retained30: k.retained_30, retained90: k.retained_90, appealType: k.appeal_type ?? "", reasonStatus: k.reason_status });
  const m = useMutate(t, c);
  const housedWithoutMoveIn = f.status === "housed" && !f.movedInOn;
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      if (housedWithoutMoveIn) return;
      m.run(`/api/v1/org/cases/${k.id}`, "PATCH", { version: k.version, ...f, movedInOn: f.movedInOn || null, appealType: f.appealType || null });
    }}>
      <div className="grid grid-2">
        <label className="field"><span>{t.labels.status}</span><select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{Object.entries(t.status).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
        <label className="field"><span>{cases.fields.reasonStatus}</span><select value={f.reasonStatus} onChange={(e) => setF({ ...f, reasonStatus: e.target.value })}>{Object.entries(cases.reasonStatus).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
        <label className="field"><span>{t.appealType}</span><select value={f.appealType} onChange={(e) => setF({ ...f, appealType: e.target.value })}><option value="">—</option>{Object.entries(t.appealTypes).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
        <label className="field"><span>{cases.fields.correction}</span><select value={f.correctionStatus} onChange={(e) => setF({ ...f, correctionStatus: e.target.value })}>{Object.entries(cases.correction).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
        <label className="field"><span>{cases.fields.movedInOn}</span><input type="date" value={f.movedInOn} onChange={(e) => setF({ ...f, movedInOn: e.target.value })} /></label>
        <label className="field"><span>{t.retained30}</span><select value={f.retained30} onChange={(e) => setF({ ...f, retained30: e.target.value })}>{Object.entries(t.retainedValues).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
        <label className="field"><span>{t.retained90}</span><select value={f.retained90} onChange={(e) => setF({ ...f, retained90: e.target.value })}>{Object.entries(t.retainedValues).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
      </div>
      {housedWithoutMoveIn && <p className="error-text">{t.legalStages.needsMoveIn}</p>}
      {f.correctionStatus === "corrected" && !f.movedInOn && <p className="notice warn small">{cases.correctedNotHoused}</p>}
      <p className="small muted">{t.appealNotAdverse}</p>
      <button className="btn" disabled={m.busy || housedWithoutMoveIn}>{c.save}</button>
      <Err e={m.err} />
    </form>
  );
}

const STAGES = ["evidence_submitted_at", "reason_acknowledged_at", "decision_revised_at", "remedy_executed_at", "material_access_restored_at"] as const;

export function StageControl({ t, c, k, done, lang }: { t: T; c: C; k: { id: string; version: number; moved_in_on: string | null }; done: Record<string, string | null>; lang: Lang }) {
  const m = useMutate(t, c);
  return (
    <>
      <ol className="stages">
        {STAGES.map((s) => {
          const at = done[s];
          const blocked = s === "material_access_restored_at" && !k.moved_in_on && !at;
          return (
            <li key={s} className={at ? "done" : ""}>
              <div className="small" style={{ fontWeight: 700 }}>{t.legalStages[s]}</div>
              <div className="small">{at ? new Date(at).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB") : "—"}</div>
              <button className="btn sm secondary" style={at ? { color: "inherit", borderColor: "currentColor" } : undefined} disabled={m.busy || blocked}
                title={blocked ? t.legalStages.needsMoveIn : undefined}
                onClick={() => m.run(`/api/v1/org/cases/${k.id}/stages`, "POST", { version: k.version, stage: s, done: !at })}>
                {at ? t.legalStages.unmark : t.legalStages.mark}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="small muted">{t.legalStages.note} {!k.moved_in_on && t.legalStages.needsMoveIn}</p>
      <Err e={m.err} />
    </>
  );
}

export function DeadlineAdd({ t, c, cases, caseId }: { t: T; c: C; cases: Dict["cases"]; caseId: string }) {
  const [f, setF] = useState({ kind: "eviction", dueOn: "" });
  const m = useMutate(t, c);
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); m.run(`/api/v1/org/cases/${caseId}/deadlines`, "POST", { ...f, note: null }); }}>
      <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} aria-label={cases.addDeadline} style={{ width: "auto" }}>{Object.entries(cases.deadlineKinds).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
      <input type="date" required value={f.dueOn} onChange={(e) => setF({ ...f, dueOn: e.target.value })} aria-label={cases.dueOn} style={{ width: "auto" }} />
      <button className="btn sm" disabled={m.busy}>{cases.addDeadline}</button>
      <Err e={m.err} />
    </form>
  );
}

export function DeadlineOutcome({ t, c, cases, id }: { t: T; c: C; cases: Dict["cases"]; id: string }) {
  const m = useMutate(t, c);
  return (
    <span className="row">
      <button className="btn sm ghost" disabled={m.busy} onClick={() => m.run(`/api/v1/org/deadlines/${id}`, "PATCH", { outcome: "met" })}>{cases.markMet}</button>
      <button className="btn sm ghost" disabled={m.busy} onClick={() => m.run(`/api/v1/org/deadlines/${id}`, "PATCH", { outcome: "missed" })}>{cases.markMissed}</button>
      <Err e={m.err} />
    </span>
  );
}

export function HoldRequest({ t, c, caseId }: { t: T; c: C; caseId: string }) {
  const [f, setF] = useState({ propertyLabel: "", holdUntil: "" });
  const m = useMutate(t, c);
  return (
    <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await m.run(`/api/v1/org/cases/${caseId}/holds`, "POST", f)) setF({ propertyLabel: "", holdUntil: "" }); }}>
      <input type="text" required maxLength={120} placeholder={t.propertyLabel} aria-label={t.propertyLabel} value={f.propertyLabel} onChange={(e) => setF({ ...f, propertyLabel: e.target.value })} style={{ width: "auto", flex: 1 }} />
      <input type="date" required aria-label={t.holdUntil} value={f.holdUntil} onChange={(e) => setF({ ...f, holdUntil: e.target.value })} style={{ width: "auto" }} />
      <button className="btn sm" disabled={m.busy}>{t.requestHold}</button>
      <Err e={m.err} />
    </form>
  );
}

export function HoldDecision({ t, c, id, status, canDecide }: { t: T; c: C; id: string; status: string; canDecide: boolean }) {
  const m = useMutate(t, c);
  return (
    <span className="row">
      {status === "requested" && canDecide && (
        <>
          <button className="btn sm" disabled={m.busy} onClick={() => m.run(`/api/v1/org/holds/${id}`, "PATCH", { decision: "approved" })}>{t.approve}</button>
          <button className="btn sm ghost" disabled={m.busy} onClick={() => m.run(`/api/v1/org/holds/${id}`, "PATCH", { decision: "rejected" })}>{t.reject}</button>
        </>
      )}
      {status === "approved" && <button className="btn sm ghost" disabled={m.busy} onClick={() => m.run(`/api/v1/org/holds/${id}`, "PATCH", { decision: "released" })}>{t.release}</button>}
      <Err e={m.err} />
    </span>
  );
}

export function CostForm({ t, c, caseId }: { t: T; c: C; caseId?: string }) {
  const empty = { kind: "funding", amountYen: "", providedBy: "", borneBy: "", benefited: "", decisionHolder: "", newDependency: "", persistenceCondition: "" };
  const [f, setF] = useState(empty);
  const m = useMutate(t, c);
  const field = (k: keyof typeof f, label: string) => (
    <label className="field"><span>{label}</span><input type="text" maxLength={200} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(Object.entries({ ...f, amountYen: Number(f.amountYen), caseId: caseId ?? null }).map(([a, b]) => [a, b === "" ? null : b]));
      if (await m.run("/api/v1/org/costs", "POST", body)) setF(empty);
    }}>
      <div className="grid grid-2">
        <label className="field"><span>{t.labels.type}</span><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(t.costKinds).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
        <label className="field"><span>{t.costFields.amount}</span><input type="number" min={0} step={1000} required value={f.amountYen} onChange={(e) => setF({ ...f, amountYen: e.target.value })} /></label>
        {field("providedBy", t.costFields.providedBy)}
        {field("borneBy", t.costFields.borneBy)}
        {field("benefited", t.costFields.benefited)}
        {field("decisionHolder", t.costFields.decisionHolder)}
        {field("newDependency", t.costFields.newDependency)}
        {field("persistenceCondition", t.costFields.persistence)}
      </div>
      <button className="btn sm" disabled={m.busy}>{c.add}</button>
      <Err e={m.err} />
    </form>
  );
}

export function GuarantorForm({ t, c }: { t: T; c: C }) {
  const [f, setF] = useState({ name: "", capTotalYen: "", capPerCaseYen: "", termMonths: "24", reserveYen: "0" });
  const m = useMutate(t, c);
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      m.run("/api/v1/org/guarantors", "POST", { name: f.name, capTotalYen: Number(f.capTotalYen), capPerCaseYen: Number(f.capPerCaseYen), termMonths: Number(f.termMonths), reserveYen: Number(f.reserveYen) });
    }}>
      <div className="grid grid-2">
        <label className="field"><span>{t.labels.name}</span><input type="text" required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field"><span>{t.capTotal}</span><input type="number" min={1} required value={f.capTotalYen} onChange={(e) => setF({ ...f, capTotalYen: e.target.value })} /></label>
        <label className="field"><span>{t.capPerCase}</span><input type="number" min={1} required value={f.capPerCaseYen} onChange={(e) => setF({ ...f, capPerCaseYen: e.target.value })} /></label>
        <label className="field"><span>{t.termMonths}</span><input type="number" min={1} max={120} required value={f.termMonths} onChange={(e) => setF({ ...f, termMonths: e.target.value })} /></label>
      </div>
      <button className="btn sm" disabled={m.busy}>{t.addGuarantor}</button>
      <Err e={m.err} />
    </form>
  );
}

export function AllocateForm({ t, c, guarantors, cases }: { t: T; c: C; guarantors: { id: string; name: string }[]; cases: { id: string; ref_code: string }[] }) {
  const [f, setF] = useState({ guarantorId: guarantors[0]?.id ?? "", caseId: cases[0]?.id ?? "", amountYen: "", termEnd: "" });
  // One key per intended allocation: a double click or a retry sends the same key and is not counted twice.
  const [key, setKey] = useState(() => (typeof window === "undefined" ? "" : randomToken()));
  const m = useMutate(t, c);
  if (!guarantors.length || !cases.length) return null;
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      if (await m.run("/api/v1/org/allocations", "POST", { ...f, amountYen: Number(f.amountYen), idempotencyKey: key || randomToken() })) {
        setKey(randomToken());
        setF({ ...f, amountYen: "" });
      }
    }}>
      <div className="grid grid-2">
        <label className="field"><span>{t.guarantors}</span><select value={f.guarantorId} onChange={(e) => setF({ ...f, guarantorId: e.target.value })}>{guarantors.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label className="field"><span>{t.refCode}</span><select value={f.caseId} onChange={(e) => setF({ ...f, caseId: e.target.value })}>{cases.map((k) => <option key={k.id} value={k.id}>{k.ref_code}</option>)}</select></label>
        <label className="field"><span>{t.amount}</span><input type="number" min={1} required value={f.amountYen} onChange={(e) => setF({ ...f, amountYen: e.target.value })} /></label>
        <label className="field"><span>{t.labels.termEnd}</span><input type="date" required value={f.termEnd} onChange={(e) => setF({ ...f, termEnd: e.target.value })} /></label>
      </div>
      <button className="btn sm" disabled={m.busy}>{t.allocate}</button>
      <Err e={m.err} />
    </form>
  );
}

export function AllocationActions({ t, c, id, amount }: { t: T; c: C; id: string; amount: number }) {
  const [claim, setClaim] = useState("");
  const m = useMutate(t, c);
  const over = claim !== "" && Number(claim) > amount;
  return (
    <span className="row">
      <button className="btn sm ghost" disabled={m.busy} onClick={() => m.run(`/api/v1/org/allocations/${id}`, "PATCH", { action: "release" })}>{t.release}</button>
      <input type="number" min={0} max={amount} placeholder={t.claimAmount} aria-label={t.claimAmount} value={claim} onChange={(e) => setClaim(e.target.value)} style={{ width: 130 }} />
      <button className="btn sm ghost" disabled={m.busy || claim === "" || over} onClick={() => m.run(`/api/v1/org/allocations/${id}`, "PATCH", { action: "claim", claimYen: Number(claim) })}>{t.claim}</button>
      {over && <span className="error-text">{t.capError}</span>}
      <Err e={m.err} />
    </span>
  );
}

export function GovernanceItemForm({ t, c, kinds }: { t: T; c: C; kinds: Record<string, string> }) {
  const [f, setF] = useState({ title: "", description: "", category: "rule_change" });
  const m = useMutate(t, c);
  return (
    <form className="card" onSubmit={async (e) => { e.preventDefault(); if (await m.run("/api/v1/org/governance", "POST", { ...f, description: f.description || null })) setF({ ...f, title: "", description: "" }); }}>
      <label className="field"><span>{t.labels.title}</span><input type="text" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <label className="field"><span>{t.labels.category}</span><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{Object.entries(kinds).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
      <label className="field"><span>{t.labels.description}</span><textarea maxLength={3000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <button className="btn sm" disabled={m.busy}>{t.newItem}</button>
      <Err e={m.err} />
    </form>
  );
}

export function StepForm({ t, c, itemId }: { t: T; c: C; itemId: string }) {
  const [f, setF] = useState({ stage: "objection", note: "", actorLabel: "" });
  const m = useMutate(t, c);
  return (
    <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await m.run(`/api/v1/org/governance/${itemId}/steps`, "POST", { ...f, note: f.note || null, actorLabel: f.actorLabel || null })) setF({ ...f, note: "" }); }}>
      <select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })} style={{ width: "auto" }} aria-label={t.addStep}>{Object.entries(t.stages).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
      <input type="text" maxLength={300} placeholder={t.labels.note} aria-label={t.labels.note} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} style={{ width: "auto", flex: 1 }} />
      <button className="btn sm" disabled={m.busy}>{t.addStep}</button>
      <Err e={m.err} />
    </form>
  );
}

export function MhegCreate({ t, c }: { t: T; c: C }) {
  const [subject, setSubject] = useState("");
  const m = useMutate(t, c);
  return (
    <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await m.run("/api/v1/org/mheg", "POST", { subject })) setSubject(""); }}>
      <input type="text" required maxLength={200} placeholder={t.labels.subject} aria-label={t.labels.subject} value={subject} onChange={(e) => setSubject(e.target.value)} style={{ width: "auto", flex: 1 }} />
      <button className="btn sm" disabled={m.busy}>{t.newAssessment}</button>
      <Err e={m.err} />
    </form>
  );
}

export function MhegItemEditor({ t, c, assessmentId, item }: { t: T; c: C; assessmentId: string; item: { condition_no: number; basis: string; status: string } }) {
  const m = useMutate(t, c);
  const save = (patch: { basis?: string; status?: string }) => m.run(`/api/v1/org/mheg/${assessmentId}`, "PATCH", { conditionNo: item.condition_no, basis: patch.basis ?? item.basis, status: patch.status ?? item.status, note: null });
  return (
    <span className="row">
      <select value={item.basis} disabled={m.busy} onChange={(e) => save({ basis: e.target.value })} style={{ width: "auto" }} aria-label="basis">{Object.entries(t.mhegBasis).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
      <select value={item.status} disabled={m.busy} onChange={(e) => save({ status: e.target.value })} style={{ width: "auto" }} aria-label="status">{Object.entries(t.mhegStatus).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
      <Err e={m.err} />
    </span>
  );
}

export function MemberForm({ t, c }: { t: T; c: C }) {
  const [f, setF] = useState({ email: "", displayName: "", role: "caseworker", password: "" });
  const m = useMutate(t, c);
  return (
    <form className="card" onSubmit={async (e) => { e.preventDefault(); if (await m.run("/api/v1/org/members", "POST", f)) setF({ email: "", displayName: "", role: "caseworker", password: "" }); }}>
      <div className="grid grid-2">
        <label className="field"><span>{t.labels.email}</span><input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label className="field"><span>{t.labels.name}</span><input type="text" required maxLength={100} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></label>
        <label className="field"><span>{t.labels.role}</span><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{(["org_admin", "caseworker", "viewer"] as const).map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}</select></label>
        <label className="field"><span>{t.labels.initialPassword}</span><input type="password" required minLength={12} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
      </div>
      <button className="btn sm" disabled={m.busy}>{t.addMember}</button>
      <Err e={m.err} />
    </form>
  );
}

export function DeleteCaseButton({ t, c, id, lang, confirmText }: { t: T; c: C; id: string; lang: Lang; confirmText: string }) {
  const router = useRouter();
  const m = useMutate(t, c);
  return (
    <>
      <button className="btn danger sm" disabled={m.busy} onClick={async () => {
        if (!window.confirm(confirmText)) return;
        if (await m.run(`/api/v1/org/cases/${id}`, "DELETE", undefined)) router.push(`/${lang}/org/cases`);
      }}>{c.delete}</button>
      <Err e={m.err} />
    </>
  );
}
