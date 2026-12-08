import type { NextRequest } from "next/server";
import { z } from "zod";
import { json, parseBody, route } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rcs/security";
import { requestPasswordReset } from "@/lib/auth/recovery";

const Schema = z.object({ email: z.string().trim().email().max(254) });

/** Always the same answer, whether or not the address has an account. */
export const POST = route(async (req: NextRequest) => {
  await rateLimit("reset", await clientKey(req));
  const { email } = await parseBody(req, Schema);
  await requestPasswordReset(email);
  return json({ ok: true }, 202);
});
