import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/rsrs/store";
import * as V from "@/lib/rsrs/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ contracts: await S.listContracts() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.proposeContract(me.id, user.id, await parseBody(req, V.ContractSchema)), 201);
});
