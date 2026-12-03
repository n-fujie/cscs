import type { NextRequest } from "next/server";
import { json, requireOrg, route } from "@/lib/http";
import { orgStats } from "@/lib/repo/org-research";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "org_research:read");
  return json({ stats: await orgStats(u.orgId) });
});
