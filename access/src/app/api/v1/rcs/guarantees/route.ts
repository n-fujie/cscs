import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { rjson } from "@/lib/rcs/http";
import { GuaranteeSchema } from "@/lib/rcs/validation";
import { createGuarantee, guarantorLoad, listGuarantees } from "@/lib/rcs/opportunity";

export const GET = route(async (req: NextRequest) => {
  const { me } = await requireMember(req);
  const [guarantees, load] = await Promise.all([listGuarantees(me.id), guarantorLoad()]);
  return rjson({ guarantees, guarantorLoad: load });
});

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await createGuarantee(me.id, user.id, await parseBody(req, GuaranteeSchema)), 201);
});
