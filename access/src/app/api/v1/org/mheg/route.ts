import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { MhegCreateSchema } from "@/lib/validation";
import { createAssessment, listAssessments } from "@/lib/repo/governance";
import { MHEG_GUARANTEES } from "@/lib/mheg";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "governance:read");
  return json({ assessments: await listAssessments(u.orgId), guarantees: MHEG_GUARANTEES });
});

export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "mheg:write");
  return json({ assessment: await createAssessment(u.orgId, u.id, await parseBody(req, MhegCreateSchema)) }, 201);
});
