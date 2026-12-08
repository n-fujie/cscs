import "server-only";
import { z } from "zod";
import { RELATIONS } from "@/lib/rcs/constants";
import { MS_LEVELS } from "@/lib/atlas/core";

/**
 * Local AI (Phase 10 §4). A model running on this machine behind an OpenAI-compatible endpoint (Ollama,
 * llama.cpp server, LM Studio and others offer one). No paid API and no outside service: the endpoint
 * must be a loopback address, so unpublished research material never leaves the machine. Anything else is
 * refused before a connection is made.
 *
 *   LOCAL_AI_URL    default http://127.0.0.1:11434/v1  (must be 127.0.0.1, ::1 or localhost)
 *   LOCAL_AI_MODEL  the model name the local server knows (required to switch the assistant on)
 *
 * What the model may do is fixed by four tasks with fixed output shapes. There is no task, and no output
 * field, for fraud findings, crime prediction, ranking or scoring people, or excluding anyone; every
 * output is a suggestion kept apart from verified evidence (ai_suggestions), and a quoted passage that
 * does not occur word for word in the material is discarded.
 */

const LOOPBACK = new Set(["127.0.0.1", "[::1]", "localhost"]);

export function localAiConfig(env: NodeJS.ProcessEnv = process.env): { url: string; model: string } | { error: string } {
  const model = env.LOCAL_AI_MODEL?.trim();
  if (!model) return { error: "not_configured" };
  const raw = (env.LOCAL_AI_URL ?? "http://127.0.0.1:11434/v1").replace(/\/+$/, "");
  let u: URL;
  try { u = new URL(raw); } catch { return { error: "bad_url" }; }
  if (!LOOPBACK.has(u.hostname) || !/^https?:$/.test(u.protocol)) return { error: "not_loopback" };
  return { url: raw, model };
}

export const TASKS = ["structure", "evidence_candidates", "contribution_candidates", "institution_compare", "shape_candidates"] as const;
export type Task = (typeof TASKS)[number];

const quote = z.string().max(600);
export const OUTPUT = {
  structure: z.object({
    question: z.string().max(1000).default(""),
    claims: z.array(z.object({ claim: z.string().max(600), quote })).max(20).default([]),
    methods: z.array(z.string().max(400)).max(20).default([]),
    data: z.array(z.string().max(400)).max(20).default([]),
    limitations: z.array(z.string().max(400)).max(20).default([]),
  }),
  evidence_candidates: z.object({
    candidates: z.array(z.object({ quote, supports: z.string().max(400), kind: z.enum(["observation", "measurement", "citation", "method", "other"]).catch("other") })).max(30).default([]),
  }),
  contribution_candidates: z.object({
    relations: z.array(z.object({ from: z.string().max(200), to: z.string().max(200), relation: z.enum(RELATIONS), quote })).max(30).default([]),
  }),
  institution_compare: z.object({
    dimensions: z.array(z.object({ dimension: z.string().max(200), a: z.string().max(600), b: z.string().max(600), quoteA: quote.default(""), quoteB: quote.default("") })).max(20).default([]),
    open_questions: z.array(z.string().max(400)).max(10).default([]),
  }),
  // Phase 11 §8: operational-shape candidates with candidate MSOI addresses. Candidates only: an address
  // outside MS0–MS10 is dropped, and nothing here is an annotation until a member records one.
  shape_candidates: z.object({
    shapes: z.array(z.object({
      shape: z.string().max(300), ms: z.array(z.string()).max(11).default([]).transform((xs) => xs.filter((x): x is (typeof MS_LEVELS)[number] => (MS_LEVELS as readonly string[]).includes(x))),
      dependency: z.string().max(400).default(""), quote,
    })).max(30).default([]),
  }),
} as const;

const RULES = `You assist research record-keeping. Answer with one JSON object only, in the shape requested, in the language of the material.
Never judge whether anyone committed fraud or misconduct, never predict crime, never score, rate or rank people, never recommend excluding, hiring, dismissing or refusing anyone, and never assess anyone's credit.
Quote passages exactly as they appear in the material; do not invent quotes, facts, names or citations. If the material does not support an item, leave it out.`;

const SHAPES: Record<Task, string> = {
  structure: `{"question": string, "claims": [{"claim": string, "quote": exact passage}], "methods": [string], "data": [string], "limitations": [string]}`,
  evidence_candidates: `{"candidates": [{"quote": exact passage that could serve as evidence, "supports": what it could support, "kind": "observation"|"measurement"|"citation"|"method"|"other"}]}`,
  contribution_candidates: `{"relations": [{"from": one of the listed items, "to": one of the listed items, "relation": ${RELATIONS.map((r) => `"${r}"`).join("|")}, "quote": exact passage that suggests it}]}`,
  shape_candidates: `{"shapes": [{"shape": a materially sustained operation or dependency described in the material, "ms": candidate addresses among "MS0".."MS10" (may be empty), "dependency": what it depends on, "quote": exact passage}]}`,
  institution_compare: `{"dimensions": [{"dimension": string, "a": how institution A handles it, "b": how institution B handles it, "quoteA": exact passage from A, "quoteB": exact passage from B}], "open_questions": [string]}`,
};

export type AssistInput = { task: Task; text: string; textB?: string; items?: string[] };

function prompt(i: AssistInput) {
  const parts = [`Task: ${i.task}\nShape: ${SHAPES[i.task]}`];
  if (i.task === "contribution_candidates") parts.push(`Listed items (use only these names): ${JSON.stringify(i.items ?? [])}`);
  if (i.task === "institution_compare") parts.push(`<institution_a>\n${i.text}\n</institution_a>\n<institution_b>\n${i.textB ?? ""}\n</institution_b>`);
  else parts.push(`<material>\n${i.text}\n</material>`);
  return parts.join("\n\n");
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const occurs = (q: string, src: string) => q === "" || norm(src).includes(norm(q));

/** Drops anything the material does not bear out: quotes not found verbatim, relations between unlisted items. */
export function groundOutput(task: Task, out: unknown, i: AssistInput): { output: unknown; dropped: number } {
  let dropped = 0;
  const keep = <T,>(arr: T[], ok: (x: T) => boolean) => arr.filter((x) => (ok(x) ? true : (dropped++, false)));
  if (task === "structure") {
    const o = OUTPUT.structure.parse(out);
    o.claims = keep(o.claims, (c) => c.quote !== "" && occurs(c.quote, i.text));
    return { output: o, dropped };
  }
  if (task === "evidence_candidates") {
    const o = OUTPUT.evidence_candidates.parse(out);
    o.candidates = keep(o.candidates, (c) => c.quote !== "" && occurs(c.quote, i.text));
    return { output: o, dropped };
  }
  if (task === "contribution_candidates") {
    const o = OUTPUT.contribution_candidates.parse(out);
    const listed = new Set(i.items ?? []);
    o.relations = keep(o.relations, (r) => listed.has(r.from) && listed.has(r.to) && r.from !== r.to && r.quote !== "" && occurs(r.quote, i.text));
    return { output: o, dropped };
  }
  if (task === "shape_candidates") {
    const o = OUTPUT.shape_candidates.parse(out);
    o.shapes = keep(o.shapes, (x) => x.shape.trim() !== "" && x.quote !== "" && occurs(x.quote, i.text));
    return { output: o, dropped };
  }
  const o = OUTPUT.institution_compare.parse(out);
  o.dimensions = keep(o.dimensions, (d) => occurs(d.quoteA, i.text) && occurs(d.quoteB, i.textB ?? ""));
  return { output: o, dropped };
}

export type AssistResult =
  | { status: "ok"; model: string; output: unknown; dropped: number }
  | { status: "unavailable"; reason: string }
  | { status: "failed"; reason: string };

/** Calls the local model. `fetchImpl` is for tests. */
export async function runAssist(i: AssistInput, fetchImpl: typeof fetch = fetch): Promise<AssistResult> {
  const cfg = localAiConfig();
  if ("error" in cfg) return { status: "unavailable", reason: cfg.error };
  let body: { choices?: { message?: { content?: string } }[] };
  try {
    const res = await fetchImpl(`${cfg.url}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: cfg.model, temperature: 0, stream: false, response_format: { type: "json_object" },
        messages: [{ role: "system", content: RULES }, { role: "user", content: prompt(i) }],
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) return { status: "failed", reason: `http_${res.status}` };
    body = await res.json();
  } catch {
    return { status: "unavailable", reason: "unreachable" };
  }
  const text = body.choices?.[0]?.message?.content ?? "";
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return { status: "failed", reason: "no_json" };
  try {
    const g = groundOutput(i.task, JSON.parse(json), i);
    return { status: "ok", model: cfg.model, ...g };
  } catch {
    return { status: "failed", reason: "bad_shape" };
  }
}
