/**
 * Device-only storage for individual users. Nothing here is ever sent to the server.
 * Versioned so a future format change can migrate old data instead of losing it.
 */
import { isIsoDate, type DeadlineKind, type Outcome } from "@/lib/clocks";

export const STORE_KEY = "cscs-access:v1";
export const PREFS_KEY = "cscs-access:prefs";

export type LocalDeadline = { id: string; kind: DeadlineKind; dueOn: string; outcome: Outcome; note?: string };

export type LocalRecord = {
  id: string;
  label: string;
  screeningBody: string;
  appliedOn: string;
  refusedOn: string;
  reasonStatus: "stated" | "unknown" | "not_disclosed";
  reasonText: string;
  documents: string;
  reReview: "yes" | "no" | "unknown";
  correction: "none" | "requested" | "corrected" | "rejected";
  movedInOn: string;
  notes: string;
  deadlines: LocalDeadline[];
  createdAt: string;
  updatedAt: string;
};

export type LocalData = { version: 1; records: LocalRecord[]; surveyDone?: boolean };

export type Prefs = { theme?: "system" | "light" | "dark"; text?: "normal" | "large" };

const EMPTY: LocalData = { version: 1, records: [] };

function uid(): string {
  return crypto.randomUUID();
}

export function emptyRecord(): LocalRecord {
  const now = new Date().toISOString();
  return {
    id: uid(), label: "", screeningBody: "", appliedOn: "", refusedOn: "", reasonStatus: "unknown", reasonText: "",
    documents: "", reReview: "unknown", correction: "none", movedInOn: "", notes: "", deadlines: [], createdAt: now, updatedAt: now,
  };
}

const DEADLINE_KINDS: DeadlineKind[] = ["eviction", "application", "re_review", "property_hold", "emergency_support", "credit_update", "other"];
const OUTCOMES: Outcome[] = ["pending", "met", "missed"];
const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const date = (v: unknown) => (typeof v === "string" && isIsoDate(v) ? v : "");
const pick = <T extends string>(v: unknown, allowed: readonly T[], dflt: T): T => (allowed.includes(v as T) ? (v as T) : dflt);

/** Validates untrusted JSON (from storage or an imported file) into a clean LocalData, or null. */
export function sanitize(raw: unknown): LocalData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { version?: unknown; records?: unknown; surveyDone?: unknown };
  if (r.version !== 1 || !Array.isArray(r.records) || r.records.length > 2000) return null;
  const records: LocalRecord[] = r.records.map((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const base = emptyRecord();
    return {
      id: typeof o.id === "string" && o.id.length <= 64 ? o.id : base.id,
      label: str(o.label, 200),
      screeningBody: str(o.screeningBody, 200),
      appliedOn: date(o.appliedOn),
      refusedOn: date(o.refusedOn),
      reasonStatus: pick(o.reasonStatus, ["stated", "unknown", "not_disclosed"] as const, "unknown"),
      reasonText: str(o.reasonText, 1000),
      documents: str(o.documents, 1000),
      reReview: pick(o.reReview, ["yes", "no", "unknown"] as const, "unknown"),
      correction: pick(o.correction, ["none", "requested", "corrected", "rejected"] as const, "none"),
      movedInOn: date(o.movedInOn),
      notes: str(o.notes, 4000),
      deadlines: Array.isArray(o.deadlines)
        ? o.deadlines.slice(0, 100).flatMap((d) => {
            const dd = (d ?? {}) as Record<string, unknown>;
            const dueOn = date(dd.dueOn);
            if (!dueOn) return [];
            return [{ id: typeof dd.id === "string" ? dd.id.slice(0, 64) : uid(), kind: pick(dd.kind, DEADLINE_KINDS, "other"), dueOn, outcome: pick(dd.outcome, OUTCOMES, "pending"), note: str(dd.note, 500) }];
          })
        : [],
      createdAt: typeof o.createdAt === "string" ? o.createdAt : base.createdAt,
      updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : base.updatedAt,
    };
  });
  return { version: 1, records, surveyDone: r.surveyDone === true };
}

export function load(): LocalData {
  if (typeof localStorage === "undefined") return EMPTY;
  try {
    return sanitize(JSON.parse(localStorage.getItem(STORE_KEY) ?? "null")) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

export function save(data: LocalData): void {
  localStorage.setItem(STORE_KEY, JSON.stringify(data));
}

export function clearAll(): void {
  localStorage.removeItem(STORE_KEY);
}

export function loadPrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Prefs;
  } catch {
    return {};
  }
}

export function savePrefs(p: Prefs): void {
  localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  const el = document.documentElement;
  if (p.theme && p.theme !== "system") el.dataset.theme = p.theme;
  else delete el.dataset.theme;
  if (p.text === "large") el.dataset.text = "large";
  else delete el.dataset.text;
}

/** Validation for a record before saving. Returns error keys, empty when valid. */
export function recordErrors(r: LocalRecord): ("dateOrder")[] {
  const errs: "dateOrder"[] = [];
  if (r.appliedOn && r.refusedOn && r.refusedOn < r.appliedOn) errs.push("dateOrder");
  return errs;
}
