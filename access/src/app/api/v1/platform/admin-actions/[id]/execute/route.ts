import type { NextRequest } from "next/server";
import { json, requirePlatform, route } from "@/lib/http";
import { execute } from "@/lib/platform/admin-actions";

export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requirePlatform(req, "accounts:manage");
  return json(await execute(admin, (await ctx.params).id));
});
