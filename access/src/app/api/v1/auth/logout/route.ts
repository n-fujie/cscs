import type { NextRequest } from "next/server";
import { json, route } from "@/lib/http";
import { logout, SESSION_COOKIE } from "@/lib/auth/session";

export const POST = route(async (req: NextRequest) => {
  await logout(req.cookies.get(SESSION_COOKIE)?.value);
  const res = json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  // Browsers that support it drop cached pages of this site; storage (device-only records) is kept.
  res.headers.set("Clear-Site-Data", '"cache"');
  res.headers.set("Cache-Control", "no-store");
  return res;
});
