import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { graph } from "@/lib/rcs/privacy";
import { rjson } from "@/lib/rcs/http";

export const GET = route(async (req: NextRequest) => rjson(await graph((await requireMember(req)).me.id)));
