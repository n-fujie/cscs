import type { NextRequest } from "next/server";
import { json, requirePlatform, route } from "@/lib/http";
import { approve } from "@/lib/platform/admin-actions";

export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requirePlatform(req, "accounts:manage");
  await approve(admin, (await ctx.params).id);
  return json({ approved: true });
});
