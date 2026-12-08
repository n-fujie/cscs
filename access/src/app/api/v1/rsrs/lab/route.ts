import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { accountingModel, benchmark } from "@/lib/rsrs/core";

/** §12 accounting comparison and §12.12 exact-vs-greedy benchmark. Synthetic countermodels, not evidence. */
export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ accounting: accountingModel(), benchmark: benchmark(64), dataKind: "synthetic" });
});
