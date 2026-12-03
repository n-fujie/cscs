import type { NextRequest } from "next/server";
import { json, requireUser, route } from "@/lib/http";

export const GET = route(async (req: NextRequest) => {
  const u = await requireUser(req);
  return json({ user: { displayName: u.displayName, role: u.role, orgName: u.orgName } });
});
