import type { NextRequest } from "next/server";
import { json, requirePlatform, route } from "@/lib/http";
import { listDemoRequests, listReports } from "@/lib/repo/public-inputs";

export const GET = route(async (req: NextRequest) => {
  await requirePlatform(req, "platform_inbox:read");
  return json({ demoRequests: await listDemoRequests(), reports: await listReports() });
});
