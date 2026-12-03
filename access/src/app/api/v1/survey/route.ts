import type { NextRequest } from "next/server";
import { json, parseBody, route } from "@/lib/http";
import { SurveySchema } from "@/lib/validation";
import { submitSurvey, surveyAggregate } from "@/lib/repo/public-inputs";

export const POST = route(async (req: NextRequest) => {
  await submitSurvey(await parseBody(req, SurveySchema));
  return json({ ok: true }, 201);
});

export const GET = route(async () => json(await surveyAggregate()));
