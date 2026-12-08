import { z } from "zod";
import { ALL_REGISTERS, FAMILY_KEYS, LINE_ACTIONS, OBS_DISPOSITIONS, SCENARIOS } from "./core";

const text = (max: number) => z.string().trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const code = z.string().trim().regex(/^[A-Z][A-Z0-9-]{1,40}$/);
const num = (min: number, max: number) => z.coerce.number().min(min).max(max);
const unit = num(0, 1);
const optUnit = z.union([z.literal(""), z.null(), z.undefined(), z.coerce.number().min(0).max(1)]).transform((v) => (v === "" || v == null ? null : v));

export const IndustrySchema = z.object({
  code,
  scenario: z.enum(SCENARIOS).optional().nullable(),
  name: text(200),
  assets: text(2000),
  labourDependence: text(2000),
  capitalDependence: text(2000),
  automation: text(2000),
  maintenance: text(2000),
  energy: text(1000),
  resources: text(1000),
  energyLimit: num(0, 1_000_000),
  resourceLimit: num(0, 1_000_000),
  criticalDependency: text(1000),
  intervention: text(1000),
  defeatTest: text(1000),
  resourceCode: code.optional().nullable(),
  dataKind: z.enum(["constructed", "fictional"]).default("constructed"),
});

export const WdtRunSchema = z.object({
  a1: unit, a2: unit, a3: unit,
  wage: num(0, 1000),
  decay: unit,
  renewal: unit,
  transition: num(0, 1000),
  dF: optUnit.optional(),
  dG: optUnit.optional(),
  thresholdStudyId: z.uuid().optional().nullable(),
});

export const ObservationSchema = z.object({
  family: z.enum(FAMILY_KEYS as [string, ...string[]]),
  register: z.enum(ALL_REGISTERS as [string, ...string[]]),
  disposition: z.enum(OBS_DISPOSITIONS),
  evidence: opt(4000),
  intervalLabel: text(200),
});

export const LineActionSchema = z.object({
  action: z.enum(LINE_ACTIONS),
  justification: text(2000),
  survivingRoute: opt(2000),
});

const zero = (max: number) => z.preprocess((v) => (v == null || v === "" ? 0 : v), num(0, max));
const triBool = z.preprocess((v) => (v === "yes" || v === true ? true : v === "no" || v === false ? false : null), z.boolean().nullable());

export const TimeAccountSchema = z.object({
  cohort: text(200),
  cohortSize: z.coerce.number().int().min(5).max(10_000_000),
  periodLabel: text(200),
  savedHours: num(0, 1e9),
  returnedHours: num(0, 1e9),
  reassignedHours: zero(1e9),
  unpaidShiftHours: zero(1e9),
  recapturedHours: zero(1e9),
  incomeMaintained: triBool,
  evidence: text(4000),
});

export const LinkSchema = z.object({ resourceCode: code });
