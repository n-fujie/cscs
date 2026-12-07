import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { participationHistory } from "@/lib/rcs/opportunity";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  return rjson({ participations: await participationHistory(me.id) });
});
