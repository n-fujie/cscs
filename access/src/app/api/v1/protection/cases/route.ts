import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/protection/store";
import * as V from "@/lib/protection/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ cases: await S.listCases() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createCase(me.id, user.id, await parseBody(req, V.CaseSchema)), 201);
});
