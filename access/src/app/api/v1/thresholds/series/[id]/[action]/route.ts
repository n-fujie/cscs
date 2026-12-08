import type { NextRequest } from "next/server";
import { ApiError, parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/thresholds/store";
import * as V from "@/lib/thresholds/validation";

/** steps: one state transition; publish: latest registers into the linked RDT and CDT studies. */
export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string; action: string }> }) => {
  const { user, me } = await requireMember(req);
  const { id, action } = await ctx.params;
  if (action === "steps") return rjson(await S.addStep(me.id, user.id, id, await parseBody(req, V.StepSchema)), 201);
  if (action === "publish") return rjson(await S.publishLatest(me.id, user.id, id), 201);
  throw new ApiError(404, "unknown_action");
});
