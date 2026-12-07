import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { listRules } from "@/lib/rcs/governance";
import { rjson } from "@/lib/rcs/http";

/** Evaluation rules are public, including to visitors who are not members. */
export const GET = route(async (_req: NextRequest) => rjson({ rules: await listRules() }));
