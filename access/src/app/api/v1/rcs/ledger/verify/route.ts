import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { verifyLedger } from "@/lib/rcs/ledger";
import { rjson } from "@/lib/rcs/http";

/** Any member can re-check the whole chain. Record ids are returned; contents are not. */
export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson(await verifyLedger());
});
