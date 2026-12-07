import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { transparency } from "@/lib/rcs/security";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson(await transparency());
});
