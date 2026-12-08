import type { NextRequest } from "next/server";
import { parseBody, route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { ProfileUpdateSchema } from "@/lib/rcs/validation";
import { updateProfile } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

export const GET = route(async (req: NextRequest) => rjson({ profile: (await requireMember(req, { gate: false })).me }));

export const PATCH = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req, { gate: false });
  await updateProfile(me.id, user.id, await parseBody(req, ProfileUpdateSchema));
  return rjson({ ok: true });
});
