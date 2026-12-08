import type { NextRequest } from "next/server";
import { json, requireOrg, route } from "@/lib/http";
import { orgFunnel } from "@/lib/recourse/store";

/** Access funnel per route. Counts, not rates per person; route comparison is descriptive unless assignment was matched. */
export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "case:read");
  return json(await orgFunnel(u.orgId));
});
