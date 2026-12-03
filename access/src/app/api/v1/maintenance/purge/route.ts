import type { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { ApiError, json, route } from "@/lib/http";
import { purgeExpired } from "@/lib/repo/public-inputs";

// Called by a scheduler (e.g. Vercel Cron) with header x-cron-secret. Not same-origin.
async function handler(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("x-cron-secret") ?? "";
  if (!secret || got.length !== secret.length || !timingSafeEqual(Buffer.from(got), Buffer.from(secret))) throw new ApiError(401, "unauthorized");
  return json({ purged: await purgeExpired() });
}

export const POST = async (req: NextRequest) => {
  // Bypass the same-origin check (the scheduler is not a browser) but keep JSON error handling.
  try {
    return await handler(req);
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ApiError) return json({ error: e.code }, e.status);
    return json({ error: "internal" }, 500);
  }
};
export const GET = route(async () => json({ error: "method_not_allowed" }, 405));
