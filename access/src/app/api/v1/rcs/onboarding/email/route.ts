import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { rateLimit, verifyEmail } from "@/lib/rcs/security";
import { EmailTokenSchema } from "@/lib/rcs/beta-validation";

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req, { gate: false });
  await rateLimit("verify", me.id);
  await verifyEmail(user.id, (await parseBody(req, EmailTokenSchema)).token);
  return rjson({ verified: true });
});
