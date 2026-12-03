import { json, route } from "@/lib/http";
import { q1 } from "@/lib/db";
import { aiConfigured } from "@/lib/appeal/ai";

export const GET = route(async () => {
  let db = "ok";
  try {
    await q1("select 1");
  } catch {
    db = "error";
  }
  return json({ status: db === "ok" ? "ok" : "degraded", db, ai: aiConfigured() ? "configured" : "off" }, db === "ok" ? 200 : 503);
});
