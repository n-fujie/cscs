import type { NextRequest } from "next/server";
import { json, requireOrg, route } from "@/lib/http";
import { listAudit } from "@/lib/repo/members";
import { orgStats } from "@/lib/repo/org-research";

/** Audit report: the action log plus aggregate statistics. ?download=1 returns an attachment. */
export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "audit:read");
  const report = { generatedAt: new Date().toISOString(), organisation: u.orgName, stats: await orgStats(u.orgId), log: await listAudit(u.orgId, 1000) };
  const res = json(report);
  if (req.nextUrl.searchParams.get("download")) res.headers.set("content-disposition", `attachment; filename="cscs-audit-${report.generatedAt.slice(0, 10)}.json"`);
  return res;
});
