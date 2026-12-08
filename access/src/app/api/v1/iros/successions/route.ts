import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/iros/store";
import * as V from "@/lib/iros/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ successions: await S.listSuccessions() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createSuccession(me.id, user.id, await parseBody(req, V.SuccessionSchema)), 201);
});
