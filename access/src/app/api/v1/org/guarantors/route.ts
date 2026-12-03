import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { GuarantorSchema } from "@/lib/validation";
import { createGuarantor, listGuarantors } from "@/lib/repo/guarantees";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "guarantee:read");
  return json({ guarantors: await listGuarantors(u.orgId), simulationOnly: true });
});

export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "guarantee:write");
  return json({ guarantor: await createGuarantor(u.orgId, u.id, await parseBody(req, GuarantorSchema)) }, 201);
});
