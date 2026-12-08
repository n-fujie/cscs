import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/iros/store";
import * as V from "@/lib/iros/validation";

/** Book VII §5: agents and evaluators that can precede or succeed one another. No score, no ranking. */
export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ agents: await S.listAgents() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createAgent(me.id, user.id, await parseBody(req, V.AgentSchema)), 201);
});
