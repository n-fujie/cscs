import type { NextRequest } from "next/server";
import { route } from "@/lib/http";
import { requireMember } from "@/lib/rcs/auth";
import { exportMine, toCsv } from "@/lib/rcs/privacy";
import { audit } from "@/lib/audit";
import { rjson } from "@/lib/rcs/http";

export const GET = route(async (req: NextRequest) => {
  const { user, me } = await requireMember(req, { gate: false });
  const data = await exportMine(me.id);
  await audit({ actorId: user.id, orgId: null, action: "rcs.export", targetType: "rcs_profile", targetId: me.id });
  const format = req.nextUrl.searchParams.get("format");
  if (format === "csv") {
    return new Response(toCsv(data), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="cscs-rcs-export.csv"`, "cache-control": "no-store" } });
  }
  const res = rjson(data);
  res.headers.set("content-disposition", `attachment; filename="cscs-rcs-export.json"`);
  return res;
});
