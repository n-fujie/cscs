import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/constitution/store";
import * as V from "@/lib/constitution/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  const rdt = req.nextUrl.searchParams.get("rdt"), cdt = req.nextUrl.searchParams.get("cdt");
  if (rdt && cdt) return rjson(await S.interpretPair(rdt, cdt));
  return rjson({ studies: await S.listStudies() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createStudy(me.id, user.id, await parseBody(req, V.StudySchema)), 201);
});
