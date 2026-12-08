import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { replayRun } from "@/lib/integration/store";

export const GET = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  await requireMember(req);
  return rjson(await replayRun((await ctx.params).id));
});
