import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { MhegCreateSchema } from "@/lib/validation";
import { createAssessment, listAssessments } from "@/lib/repo/governance";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "governance:read");
  return json({ assessments: await listAssessments(u.orgId), conditionsConfigured: false });
});

export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "mheg:write");
  const b = await parseBody(req, MhegCreateSchema);
  return json({ assessment: await createAssessment(u.orgId, u.id, b.subject, b.caseId ?? null) }, 201);
});
