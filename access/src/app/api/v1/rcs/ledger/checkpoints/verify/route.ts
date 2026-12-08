import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { verifyCheckpoint } from "@/lib/rcs/security";
import { CheckpointSchema } from "@/lib/rcs/beta-validation";

/** Checks a checkpoint kept outside the database against the current ledger. Read-only. */
export const POST = route(async (req: NextRequest) => {
  await requireMember(req, { gate: false });
  return rjson(await verifyCheckpoint(await parseBody(req, CheckpointSchema)));
});
