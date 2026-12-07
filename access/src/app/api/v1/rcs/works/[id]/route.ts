import type { NextRequest } from "next/server";
import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { updateWorkVisibility, workDetail } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

type Ctx = RouteContext<"/api/v1/rcs/works/[id]">;

export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const { me } = await requireMember(req);
  return rjson(await workDetail(me.id, (await ctx.params).id));
});

const Patch = z.object({ visibility: z.enum(["private", "members", "public"]), withdrawn: z.boolean() });

export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const { user, me } = await requireMember(req);
  const b = await parseBody(req, Patch);
  await updateWorkVisibility(me.id, user.id, (await ctx.params).id, b.visibility, b.withdrawn);
  return rjson({ ok: true });
});
