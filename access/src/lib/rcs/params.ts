import { GOVERNED, PARAMS, PHASE2_DEFAULTS } from "./constants";

/**
 * Rule governance with effect: the parameter values the application uses come from the rule versions
 * in force (a version on trial applies during its trial). Values outside the fixed floors/ceilings in
 * GOVERNED are refused at proposal time and ignored here.
 *
 * Every record that depends on these values (verification request, guarantee, audit, opportunity)
 * stores the values it was opened under. Later rule changes apply to new records only.
 */

export type Params = { -readonly [K in keyof typeof PARAMS]: number } & { -readonly [K in keyof typeof PHASE2_DEFAULTS]: number };
export type RuleRow = { code: string; status: string; params: Record<string, unknown> | null; effective_from: Date | string; expires_at: Date | string | null };

export function defaults(): Params {
  return { ...PARAMS, ...PHASE2_DEFAULTS } as Params;
}

/** Pure: the effective values given the rule versions, with the rule version each value came from. */
export function effectiveFrom(rules: RuleRow[], now = new Date()): { values: Params; sources: Record<string, string> } {
  const values = defaults() as Params & Record<string, number>;
  const sources: Record<string, string> = {};
  for (const code of new Set(rules.map((r) => r.code))) {
    const versions = rules.filter((r) => r.code === code);
    const current = versions.find((v) => v.status === "trial") ?? versions.find((v) => v.status === "active");
    if (!current || !current.params) continue;
    if (current.expires_at && new Date(current.expires_at) < now && current.status === "active") continue; // expired: defaults apply until members reconfirm
    if (new Date(current.effective_from) > now) continue;
    for (const [k, raw] of Object.entries(current.params)) {
      const g = GOVERNED[k];
      if (!g || g.rule !== code || typeof raw !== "number" || !inBounds(k, raw)) continue;
      (values as Record<string, number>)[k] = raw;
      sources[k] = `${code}:${current.status}`;
    }
  }
  return { values, sources };
}

export function inBounds(key: string, v: number): boolean {
  const g = GOVERNED[key];
  if (!g || !Number.isFinite(v)) return false;
  if (g.integer && !Number.isInteger(v)) return false;
  return v >= g.min && v <= g.max;
}

/** Checks proposed parameter changes: known keys, governed by the targeted rule, within floors and ceilings. */
export function validateProposedParams(targetCode: string, p: Record<string, unknown>): string[] {
  const errors: string[] = [];
  for (const [k, v] of Object.entries(p)) {
    const g = GOVERNED[k];
    if (!g) errors.push(`${k}: not a governed parameter`);
    else if (g.rule !== targetCode) errors.push(`${k}: governed by ${g.rule}, not ${targetCode}`);
    else if (typeof v !== "number" || !inBounds(k, v)) errors.push(`${k}: must be ${g.integer ? "an integer " : ""}between ${g.min} and ${g.max}`);
  }
  return errors;
}

/** A small picture of what a proposal would change: before and after for each parameter. */
export function paramDiff(current: Params, proposed: Record<string, unknown>) {
  return Object.entries(proposed).map(([k, v]) => ({ key: k, before: (current as Record<string, number>)[k] ?? null, after: v as number }));
}

/** Reads a stored snapshot, filling anything missing (records from before Phase 2) from the defaults. */
export function fromSnapshot(snap: unknown): Params {
  return { ...defaults(), ...(snap && typeof snap === "object" ? (snap as Record<string, number>) : {}) } as Params;
}
