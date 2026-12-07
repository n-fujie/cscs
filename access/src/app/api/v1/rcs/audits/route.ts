import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { AuditSchema } from "@/lib/rcs/validation";
import { auditsNeedingReview, createAudit, listAudits } from "@/lib/rcs/audits";
import { rateLimit } from "@/lib/rcs/security";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  const [audits, needingReview] = await Promise.all([listAudits(me.id), auditsNeedingReview(me.id)]);
  return rjson({ audits, needingReview });
});

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  await rateLimit("audit", me.id);
  return rjson(await createAudit(me.id, user.id, await parseBody(req, AuditSchema)), 201);
});
