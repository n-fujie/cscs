import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { WorkSchema } from "@/lib/rcs/validation";
import { createWork, listWorks } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  return rjson({ works: await listWorks(me.id, { mine: req.nextUrl.searchParams.get("mine") === "1" }) });
});

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await createWork(me.id, user.id, await parseBody(req, WorkSchema)), 201);
});
