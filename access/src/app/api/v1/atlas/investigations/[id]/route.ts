import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/atlas/store";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  await requireMember(req);
  return rjson(await S.investigationDetail((await ctx.params).id));
});
