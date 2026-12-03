/** The three clocks: pure date logic shared by the device records and the institutional cases. */

export type Clock = "credit" | "system" | "bodily";
export type DeadlineKind =
  | "eviction"
  | "application"
  | "re_review"
  | "property_hold"
  | "emergency_support"
  | "credit_update"
  | "other";
export type Outcome = "pending" | "met" | "missed";

export type Deadline = { kind: DeadlineKind; dueOn: string; outcome: Outcome; clock?: Clock };

/** Which clock a kind of deadline belongs to. */
export const CLOCK_OF: Record<DeadlineKind, Clock> = {
  credit_update: "credit",
  application: "system",
  re_review: "system",
  property_hold: "system",
  eviction: "bodily",
  emergency_support: "bodily",
  other: "system",
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(v: string): boolean {
  if (!ISO.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Whole days from `from` to `to` (positive when `to` is later). Dates are YYYY-MM-DD. */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export function todayIso(now = new Date()): string {
  // Japan time: the pilot region is Tokyo.
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function clockOf(d: Deadline): Clock {
  return d.clock ?? CLOCK_OF[d.kind];
}

export type ClockSummary = {
  clock: Clock;
  next: (Deadline & { daysLeft: number }) | null;
  pending: number;
  met: number;
  missed: number;
};

export function summarise(deadlines: Deadline[], today: string): Record<Clock, ClockSummary> {
  const out = {} as Record<Clock, ClockSummary>;
  for (const clock of ["credit", "system", "bodily"] as Clock[]) {
    const mine = deadlines.filter((d) => clockOf(d) === clock);
    const pending = mine
      .filter((d) => d.outcome === "pending")
      .map((d) => ({ ...d, daysLeft: daysBetween(today, d.dueOn) }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
    out[clock] = {
      clock,
      next: pending[0] ?? null,
      pending: pending.length,
      met: mine.filter((d) => d.outcome === "met").length,
      missed: mine.filter((d) => d.outcome === "missed").length,
    };
  }
  return out;
}

/**
 * How many days the latest pending system deadline falls after the earliest pending
 * bodily deadline. A positive gap means the institution's process would end after the
 * person's life deadline: the correction would arrive too late.
 */
export function systemBodilyGap(deadlines: Deadline[]): number | null {
  const pending = deadlines.filter((d) => d.outcome === "pending");
  const bodily = pending.filter((d) => clockOf(d) === "bodily").map((d) => d.dueOn).sort();
  const system = pending.filter((d) => clockOf(d) === "system").map((d) => d.dueOn).sort();
  if (!bodily.length || !system.length) return null;
  return daysBetween(bodily[0], system[system.length - 1]);
}
