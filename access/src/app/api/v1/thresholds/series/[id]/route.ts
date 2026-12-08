import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/thresholds/store";

export const GET = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  await requireMember(req);
  return rjson(await S.seriesDetail((await ctx.params).id));
});
