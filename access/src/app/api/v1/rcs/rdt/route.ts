import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { RdtSchema } from "@/lib/rcs/validation";
import { addObservation, rdtView } from "@/lib/rcs/rdt";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  return rjson(await rdtView(me.id, me.id));
});

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await addObservation(me.id, user.id, await parseBody(req, RdtSchema)), 201);
});
