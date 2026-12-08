import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/schedules/store";
import { DocumentSchema } from "@/lib/schedules/validation";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  return rjson({ documents: await S.listDocuments(me.id) });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createDocument(me.id, user.id, await parseBody(req, DocumentSchema)), 201);
});
