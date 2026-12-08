import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/production/store";
import * as V from "@/lib/production/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ industries: await S.listIndustries() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createIndustry(me.id, user.id, await parseBody(req, V.IndustrySchema)), 201);
});
