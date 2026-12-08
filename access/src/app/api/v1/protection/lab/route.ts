import type { NextRequest } from "next/server";
import { ApiError, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { STUDY_A_EXPECTED, STUDY_B_BOOK, separationWitnesses, studyA, studyB } from "@/lib/protection/core";
import { LabQuerySchema } from "@/lib/protection/validation";

/** §8 Study A (exact), §6.2 separation witnesses (exact), §10.1–§10.3 Study B (this build's own seeds). Constructed, not observed. */
export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  const parsed = LabQuerySchema.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) throw new ApiError(400, "invalid_query");
  const { exchange: _e, ...a } = studyA();
  return rjson({ studyA: a, expectedA: STUDY_A_EXPECTED, witnesses: separationWitnesses(), studyB: studyB(parsed.data.seeds), bookB: STUDY_B_BOOK, dataKind: "constructed" });
});
