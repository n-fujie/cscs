import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { audit } from "@/lib/audit";
import { listSessions, revokeSessions, SESSION_COOKIE } from "@/lib/auth/session";
import { SessionRevokeSchema } from "@/lib/rcs/beta-validation";

export const GET = route(async (req: NextRequest) => {
  const { user } = await requireMember(req, { gate: false });
  return rjson({ sessions: await listSessions(user.id, req.cookies.get(SESSION_COOKIE)?.value) });
});
/** Ends one of the member's own sessions, or all except the current one. */
export const DELETE = route(async (req: NextRequest) => {
  const { user } = await requireMember(req, { gate: false });
  const { id } = await parseBody(req, SessionRevokeSchema);
  const ended = await revokeSessions(user.id, req.cookies.get(SESSION_COOKIE)?.value, id);
  await audit({ actorId: user.id, orgId: null, action: "rcs.sessions.revoke", targetType: "user", targetId: user.id, detail: { ended } });
  return rjson({ ended });
});
