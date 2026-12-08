import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { resendVerification } from "@/lib/rcs/security";

/** A new code goes to the outbox; at most three per hour. */
export const POST = route(async (req: NextRequest) => {
  const { user } = await requireMember(req, { gate: false });
  await resendVerification(user.id);
  return rjson({ queued: true }, 202);
});
