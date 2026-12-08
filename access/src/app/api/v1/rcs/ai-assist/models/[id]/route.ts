import type { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { rjson } from "@/lib/rcs/http";
import { requireMember } from "@/lib/rcs/auth";
import { expireModel } from "@/lib/ai/suggestions";

type Ctx = { params: Promise<{ id: string }> };
const Schema = z.strictObject({ action: z.literal("expire"), reason: z.string().trim().min(3).max(500) });
export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireMember(req);
  const b = await parseBody(req, Schema);
  await expireModel(user.id, (await ctx.params).id, b.reason);
  return rjson({ expired: true });
});
