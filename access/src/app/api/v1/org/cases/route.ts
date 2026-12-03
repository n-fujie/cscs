import type { NextRequest } from "next/server";
import { json, parseBody, requireOrg, route } from "@/lib/http";
import { CaseCreateSchema } from "@/lib/validation";
import { createCase, listCases } from "@/lib/repo/cases";

export const GET = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "case:read");
  return json({ cases: await listCases(u.orgId) });
});

export const POST = route(async (req: NextRequest) => {
  const u = await requireOrg(req, "case:write");
  return json({ case: await createCase(u.orgId, u.id, await parseBody(req, CaseCreateSchema)) }, 201);
});
