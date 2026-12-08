import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { requireMember } from "@/lib/rcs/auth";
import { DeleteAccountSchema } from "@/lib/rcs/validation";
import { deleteAccount } from "@/lib/rcs/privacy";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req, { gate: false });
  await parseBody(req, DeleteAccountSchema);
  const res = rjson(await deleteAccount(me.id, user.id));
  res.cookies.delete(SESSION_COOKIE);
  return res;
});
