import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { allocationCountermodel, cashTransferCountermodel, franchiseWitness, labourCountermodel, nonmonetaryGate, studyOne, STUDY_I_EXPECTED } from "@/lib/production/core";

/** §11.2 Study I and §11.11 exact countermodels. Constructed worlds, not observations. */
export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({
    studyOne: studyOne(), expected: STUDY_I_EXPECTED, labour: labourCountermodel(), cash: cashTransferCountermodel(),
    gate: nonmonetaryGate(), allocation: allocationCountermodel(), franchise: franchiseWitness(), dataKind: "constructed",
  });
});
