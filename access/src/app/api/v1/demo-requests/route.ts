import type { NextRequest } from "next/server";
import { json, parseBody, route } from "@/lib/http";
import { DemoRequestSchema } from "@/lib/validation";
import { submitDemoRequest } from "@/lib/repo/public-inputs";

export const POST = route(async (req: NextRequest) => {
  await submitDemoRequest(await parseBody(req, DemoRequestSchema));
  return json({ ok: true }, 201);
});
