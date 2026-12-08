import type { NextRequest } from "next/server";
import { z } from "zod";
import { json, parseBody, route } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rcs/security";
import { setPasswordWithToken } from "@/lib/auth/recovery";

const Schema = z.object({ token: z.string().min(20).max(100), password: z.string().min(12).max(200) });

/** Sets the password from a reset or invitation link. Every existing session of the account ends. */
export const POST = route(async (req: NextRequest) => {
  await rateLimit("reset", await clientKey(req));
  const { token, password } = await parseBody(req, Schema);
  return json({ ok: true, kind: await setPasswordWithToken(token, password) });
});
