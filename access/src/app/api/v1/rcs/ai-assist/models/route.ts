import type { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { rjson } from "@/lib/rcs/http";
import { requireMember } from "@/lib/rcs/auth";
import { listModels, registerModel } from "@/lib/ai/suggestions";

const Schema = z.strictObject({ name: z.string().trim().min(1).max(200), digest: z.string().trim().max(200).optional().nullable().transform((v) => v || null) });
export const GET = route(async (req: NextRequest) => { await requireMember(req); return rjson({ models: await listModels() }); });
export const POST = route(async (req: NextRequest) => {
  const { me, user } = await requireMember(req);
  return rjson(await registerModel(me.id, user.id, await parseBody(req, Schema)), 201);
});
