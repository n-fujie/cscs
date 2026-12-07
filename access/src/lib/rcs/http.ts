import "server-only";
import { json } from "@/lib/http";

/** RCS responses are personal research records: never cached, never indexed, not offered for AI training. */
export function rjson(data: unknown, status = 200) {
  const res = json(data, status);
  res.headers.set("cache-control", "no-store");
  res.headers.set("x-robots-tag", "noindex, noai, noimageai");
  return res;
}
