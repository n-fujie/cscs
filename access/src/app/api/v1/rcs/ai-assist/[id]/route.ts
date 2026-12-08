import type { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { rjson as json } from "@/lib/rcs/http";
import { requireMember } from "@/lib/rcs/auth";
import { decideSuggestion } from "@/lib/ai/suggestions";

const Schema = z.object({ status: z.enum(["dismissed", "adopted"]), adoptedRef: z.string().trim().min(1).max(200).nullable().default(null) });

/** Dismiss a suggestion, or mark it adopted once the real record exists (adoptedRef names it). */
export const PATCH = route(async (req: NextRequest, ctx: RouteContext<"/api/v1/rcs/ai-assist/[id]">) => {
  const { me, user } = await requireMember(req);
  const { id } = await ctx.params;
  const b = await parseBody(req, Schema);
  await decideSuggestion(me.id, user.id, id, b.status, b.adoptedRef);
  return json({ ok: true });
});
