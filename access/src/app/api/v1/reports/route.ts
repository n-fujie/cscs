import type { NextRequest } from "next/server";
import { json, parseBody, route } from "@/lib/http";
import { ReportSchema } from "@/lib/validation";
import { reportCounts, submitReport } from "@/lib/repo/public-inputs";

export const POST = route(async (req: NextRequest) => {
  await submitReport(await parseBody(req, ReportSchema));
  return json({ ok: true }, 201);
});

export const GET = route(async () => json({ counts: await reportCounts() }));
