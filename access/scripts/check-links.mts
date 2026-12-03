/** Checks that every external link in the app still responds. `npm run check:links` */
import { SOURCES } from "../src/lib/housing/sources";

const extra = ["https://philpapers.org/rec/FUJCSC", "https://cscs.platodesignlab.com"];
const urls = [...SOURCES.map((s) => s.url), ...extra];
let failed = 0;
for (const url of urls) {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000) });
    const ok = res.status < 400 || (url.includes("philpapers.org") && res.status === 403);
    if (!ok) failed++;
    console.log(`${ok ? "ok  " : "FAIL"} ${res.status} ${url}${res.status === 403 ? " (bot check; verify by hand)" : ""}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ---  ${url} (${(e as Error).message})`);
  }
}
console.log(`${urls.length - failed}/${urls.length} reachable`);
process.exit(failed ? 1 : 0);
