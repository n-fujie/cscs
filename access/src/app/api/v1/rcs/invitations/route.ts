import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { InviteSchema } from "@/lib/rcs/validation";
import { createInvitation, myInvitations, rateLimit } from "@/lib/rcs/security";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  return rjson({ invitations: await myInvitations(me.id) });
});

/** The code is returned once and stored only as a hash. */
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  await rateLimit("invite", me.id);
  return rjson(await createInvitation(me.id, user.id, (await parseBody(req, InviteSchema)).note), 201);
});
