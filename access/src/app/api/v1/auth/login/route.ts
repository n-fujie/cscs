import type { NextRequest } from "next/server";
import { json, parseBody, route } from "@/lib/http";
import { LoginSchema } from "@/lib/validation";
import { login, SESSION_COOKIE } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { clientKey, rateLimit } from "@/lib/rcs/security";

export const POST = route(async (req: NextRequest) => {
  await rateLimit("login", await clientKey(req));
  const { email, password } = await parseBody(req, LoginSchema);
  const r = await login(email, password, req.headers.get("user-agent"));
  if (!r.ok) return json({ error: r.reason }, r.reason === "locked" ? 423 : 401);
  await audit({ actorId: r.user.id, orgId: r.user.orgId, action: "auth.login" });
  const res = json({ user: { displayName: r.user.displayName, role: r.user.role, orgName: r.user.orgName } });
  res.cookies.set(SESSION_COOKIE, r.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: r.expires,
  });
  return res;
});
