import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { AllocationSchema } from "@/lib/validation";
import { allocate, listAllocations } from "@/lib/repo/guarantees";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "guarantee:read");
  return json({ allocations: await listAllocations(u.orgId), simulationOnly: true });
});

export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "guarantee:write");
  const r = await allocate(u.orgId, u.id, await parseBody(req, AllocationSchema));
  return json({ allocation: r, simulationOnly: true }, r.replayed ? 200 : 201);
});
