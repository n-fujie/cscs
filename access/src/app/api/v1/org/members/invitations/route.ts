import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { MemberInviteSchema } from "@/lib/validation";
import { inviteMember } from "@/lib/auth/recovery";

/** Invites a member by email; they set their own password from the link (no initial password is shared). */
export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "members:manage");
  return json({ member: await inviteMember(u.orgId, u.id, await parseBody(req, MemberInviteSchema)) }, 201);
});
