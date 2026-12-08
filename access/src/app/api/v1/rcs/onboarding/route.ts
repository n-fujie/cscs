import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { onboardingState } from "@/lib/rcs/security";

/** Closed-beta state: verified address, current consent, whether the member may act on shared records. */
export const GET = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req, { gate: false });
  return rjson(await onboardingState(me.id, user.id));
});
