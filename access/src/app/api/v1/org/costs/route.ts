import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { CostSchema } from "@/lib/validation";
import { addCost, listCosts } from "@/lib/repo/guarantees";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "case:read");
  return json({ costs: await listCosts(u.orgId) });
});

export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "cost:write");
  return json({ cost: await addCost(u.orgId, u.id, await parseBody(req, CostSchema)) }, 201);
});
