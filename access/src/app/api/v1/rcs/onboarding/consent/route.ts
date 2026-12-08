import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { giveConsent, withdrawConsent } from "@/lib/rcs/security";
import { ConsentSchema } from "@/lib/rcs/beta-validation";

/** Records and verification are required to take part; research use of aggregates is optional. */
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req, { gate: false });
  const b = await parseBody(req, ConsentSchema);
  await giveConsent(me.id, user.id, b.version, b.scopes);
  return rjson({ given: true }, 201);
});
/** Withdrawing is never gated: leaving must always be possible. */
export const DELETE = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req, { gate: false });
  await withdrawConsent(me.id, user.id);
  return rjson({ withdrawn: true });
});
