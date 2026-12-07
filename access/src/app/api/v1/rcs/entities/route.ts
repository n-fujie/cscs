import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { EntitySchema } from "@/lib/rcs/validation";
import { createEntity, listEntities } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ entities: await listEntities() });
});

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await createEntity(me.id, user.id, await parseBody(req, EntitySchema)), 201);
});
