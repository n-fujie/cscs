import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { createCheckpoint, rateLimit } from "@/lib/rcs/security";

/** Returns the ledger head for the member to keep outside this database. */
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req, { gate: false });
  await rateLimit("write", me.id);
  return rjson(await createCheckpoint(me.id, user.id), 201);
});
