import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { RequestSchema } from "@/lib/rcs/validation";
import { createRequest, listRequests } from "@/lib/rcs/verification";
import { rjson } from "@/lib/rcs/http";

export const GET = route(async (req: NextRequest) => rjson({ requests: await listRequests((await requireMember(req)).me.id) }));

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await createRequest(me.id, user.id, await parseBody(req, RequestSchema)), 201);
});
