import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { measurementHistory, snapshotMeasurements } from "@/lib/rcs/measures";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  return rjson({ history: await measurementHistory(me.id) });
});

/** Computes the measurements from the record now and stores a dated snapshot. */
export const POST = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  return rjson({ measurements: await snapshotMeasurements(me.id) }, 201);
});
