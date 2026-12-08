import type { NextRequest } from "next/server";
import { ApiError, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { rateLimit } from "@/lib/rcs/security";
import { DEFAULT_PARAMS, seedList, simulate } from "@/lib/integration/sim";
import { SimQuerySchema } from "@/lib/integration/validation";

/** Deterministic synthetic comparison with default parameters. Rate-limited: it is CPU work. */
export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  await rateLimit("simulate", me.id);
  const parsed = SimQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) throw new ApiError(400, "invalid_query");
  return rjson(simulate(DEFAULT_PARAMS, seedList(parsed.data.seeds), parsed.data.sensitivity === "1"));
});
