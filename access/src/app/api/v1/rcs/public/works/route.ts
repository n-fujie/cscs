import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { listPublicWorks } from "@/lib/rcs/works";
import { rjson } from "@/lib/rcs/http";

/** Works their owners made public. No login. Private and member-only records never appear here. */
export const GET = route(async (_req: NextRequest) => rjson({ works: await listPublicWorks() }));
