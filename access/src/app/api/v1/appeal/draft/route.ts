import type { NextRequest } from "next/server";
import { json, parseBody, route } from "@/lib/http";
import { AppealDraftSchema } from "@/lib/validation";
import { draft } from "@/lib/appeal/templates";
import { polishLetter } from "@/lib/appeal/ai";
import { clientKey, rateLimit } from "@/lib/rcs/security";

// Stateless: nothing in the request is stored or logged. Polishing is rate-limited by a salted client hash
// (a counter only; see clientKey).
export const POST = route(async (req: NextRequest) => {
  const body = await parseBody(req, AppealDraftSchema);
  const template = draft(body.lang, body.type, body.fields);
  if (!body.polish) return json({ text: template, ai: "not_requested" });
  await rateLimit("aiPolish", await clientKey(req));
  const p = await polishLetter(template, body.lang);
  if (p.status === "polished") return json({ text: p.text, template, ai: "polished", masked: p.masked });
  return json({ text: template, ai: p.status, masked: p.masked });
});
