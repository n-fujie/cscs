import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { MemberSchema } from "@/lib/validation";
import { addMember, listMembers } from "@/lib/repo/members";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "members:manage");
  return json({ members: await listMembers(u.orgId) });
});

export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "members:manage");
  return json({ member: await addMember(u.orgId, u.id, await parseBody(req, MemberSchema)) }, 201);
});
