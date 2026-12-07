import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { currentParams } from "@/lib/rcs/links";
import { GOVERNED } from "@/lib/rcs/constants";

/** Public: the parameter values in force, the rule version each comes from, and the fixed bounds. */
export const GET = route(async (_req: NextRequest) => {
  const { values, sources } = await currentParams();
  return rjson({ values, sources, governed: GOVERNED });
});
