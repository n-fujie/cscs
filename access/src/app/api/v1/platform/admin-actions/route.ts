import type { NextRequest } from "next/server";
import { json, parseBody, requirePlatform, route } from "@/lib/http";
import { listActions, propose, ProposeSchema } from "@/lib/platform/admin-actions";

export const GET = route(async (req: NextRequest) => {
  await requirePlatform(req, "accounts:manage");
  return json({ actions: await listActions() });
});
export const POST = route(async (req: NextRequest) => {
  const admin = await requirePlatform(req, "accounts:manage");
  return json(await propose(admin, await parseBody(req, ProposeSchema)), 201);
});
