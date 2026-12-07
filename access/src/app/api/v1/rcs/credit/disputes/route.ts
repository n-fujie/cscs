import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { CreditDisputeSchema } from "@/lib/rcs/validation";
import { q } from "@/lib/db";
import { audit } from "@/lib/audit";
import { rjson } from "@/lib/rcs/http";

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  const d = await parseBody(req, CreditDisputeSchema);
  const { 0: row } = await q<{ id: string }>(`insert into rcs_credit_disputes (profile_id, dimension, grounds) values ($1,$2,$3) returning id`, [me.id, d.dimension, d.grounds]);
  await audit({ actorId: user.id, orgId: null, action: "rcs.credit.dispute", targetType: "rcs_profile", targetId: me.id, detail: { dimension: d.dimension } });
  return rjson(row, 201);
});
