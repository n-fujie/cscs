import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import * as S from "@/lib/constitution/store";
import * as V from "@/lib/constitution/validation";

export const GET = route(async (req: NextRequest) => {
  await requireMember(req);
  return rjson({ attestations: await S.listAttestations() });
});
export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await S.createAttestation(me.id, user.id, await parseBody(req, V.AttestationSchema)), 201);
});
