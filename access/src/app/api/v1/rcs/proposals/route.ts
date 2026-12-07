import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { ProposalSchema } from "@/lib/rcs/validation";
import { createProposal, listProposals } from "@/lib/rcs/governance";
import { rjson } from "@/lib/rcs/http";

export const GET = route(async (_req: NextRequest) => rjson({ proposals: await listProposals() }));

export const POST = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req);
  return rjson(await createProposal(me.id, user.id, await parseBody(req, ProposalSchema)), 201);
});
