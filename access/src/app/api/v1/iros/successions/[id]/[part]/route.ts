import type { NextRequest } from "next/server";
import { ApiError, parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/iros/store";
import { PART_SCHEMAS, type Part } from "@/lib/iros/validation";

/** One independent record per call: shapes, criteria, responsibility, capacities, challenges, equivalence, declines, individuation, advance. */
export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string; part: string }> }) => {
  const { user, me } = await requireMember(req);
  const { id, part } = await ctx.params;
  if (!(part in PART_SCHEMAS)) throw new ApiError(404, "unknown_part");
  const p = part as Part;
  return rjson(await S.addPart(me.id, user.id, id, p, await parseBody(req, PART_SCHEMAS[p] as never)), p === "advance" ? 200 : 201);
});
