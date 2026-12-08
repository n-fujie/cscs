import type { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { rjson as json } from "@/lib/rcs/http";
import { requireMember } from "@/lib/rcs/auth";
import { rateLimit } from "@/lib/rcs/security";
import { ITEM_TASKS, TASKS, localAiConfig } from "@/lib/ai/local";
import { assist, listSuggestions } from "@/lib/ai/suggestions";

const Schema = z.object({
  task: z.enum(TASKS),
  text: z.string().trim().min(20).max(20000),
  textB: z.string().trim().max(20000).optional(),
  items: z.array(z.string().trim().min(1).max(200)).max(40).optional(),
}).refine((b) => b.task !== "institution_compare" || (b.textB && b.textB.length >= 20), { path: ["textB"], message: "two institutions are compared" })
  .refine((b) => !ITEM_TASKS.includes(b.task) || (b.items && b.items.length >= 2), { path: ["items"], message: "list at least two items" });

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  const cfg = localAiConfig();
  return json({ available: !("error" in cfg), reason: "error" in cfg ? cfg.error : null, suggestions: await listSuggestions(me.id) });
});

export const POST = route(async (req: NextRequest) => {
  const { me, user } = await requireMember(req);
  await rateLimit("aiAssist", me.id);
  return json(await assist(me.id, user.id, await parseBody(req, Schema)), 201);
});
