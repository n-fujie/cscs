import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/constitution/store";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ institutions: await S.listInstitutions() });
});
