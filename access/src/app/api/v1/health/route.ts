import { json, route } from "@/lib/http";
import { q1 } from "@/lib/db";
import { aiConfigured } from "@/lib/appeal/ai";
import { modeState } from "@/lib/mode";

export const GET = route(async () => {
  let db = "ok";
  try {
    await q1("select 1");
  } catch {
    db = "error";
  }
  const m = modeState();
  return json({ status: db === "ok" ? "ok" : "degraded", db, ai: aiConfigured() ? "configured" : "off", mode: m.effective, modeRequested: m.requested, modeBlockers: m.blockers.length }, db === "ok" ? 200 : 503);
});
