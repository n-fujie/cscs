import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/thresholds/store";
import * as V from "@/lib/thresholds/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ series: await S.listSeries() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createSeries(me.id, user.id, await parseBody(req, V.SeriesSchema)), 201);
});
