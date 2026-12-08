import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/constitution/store";
import * as V from "@/lib/constitution/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ cases: await S.listExpiryCases(), institutions: await S.listInstitutions() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createExpiryCase(me.id, user.id, await parseBody(req, V.ExpiryCaseSchema)), 201);
});
