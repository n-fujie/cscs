import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { rateLimit } from "@/lib/rcs/security";
import * as S from "@/lib/integration/store";
import { RunSchema } from "@/lib/integration/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ runs: await S.listRuns() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  await rateLimit("simulate", me.id);
  return rjson(await S.createRun(me.id, user.id, await parseBody(req, RunSchema)), 201);
});
