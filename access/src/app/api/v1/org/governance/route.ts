import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { GovernanceItemSchema } from "@/lib/validation";
import { createItem, governanceState, listItems } from "@/lib/repo/governance";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "governance:read");
  const items = await listItems(u.orgId);
  return json({ items: items.map((i) => ({ ...i, ...governanceState(i.steps.map((s) => s.stage)) })) });
});

export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "governance:write");
  return json({ item: await createItem(u.orgId, u.id, await parseBody(req, GovernanceItemSchema)) }, 201);
});
