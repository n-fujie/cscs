import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// The service worker runs in public/sw.js. The in-app browser used for checks cannot register service
// workers, so its caching rules are exercised here in a simulated worker scope.
function load() {
  const stores = new Map<string, Map<string, unknown>>();
  const handlers: Record<string, (e: any) => void> = {};
  const caches = {
    open: async (k: string) => {
      if (!stores.has(k)) stores.set(k, new Map());
      const s = stores.get(k)!;
      return { put: async (req: any, res: unknown) => { s.set(typeof req === "string" ? req : new URL(req.url).pathname, res); }, addAll: async (urls: string[]) => urls.forEach((u) => s.set(u, "shell")) };
    },
    keys: async () => [...stores.keys()],
    delete: async (k: string) => stores.delete(k),
    match: async (req: any) => { const p = typeof req === "string" ? req : new URL(req.url).pathname; for (const s of stores.values()) if (s.has(p)) return s.get(p); return undefined; },
  };
  const self = { addEventListener: (t: string, h: (e: any) => void) => { handlers[t] = h; }, skipWaiting: () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), { self, caches, location: { origin: "https://cscs.test" }, URL, fetch: async () => ({ ok: true, clone: () => "page" }), Promise, Set });
  const navigate = async (path: string) => {
    let p: Promise<unknown> | undefined;
    handlers.fetch({ request: { url: `https://cscs.test${path}`, method: "GET", mode: "navigate" }, respondWith: (x: Promise<unknown>) => { p = x; } });
    await p; await new Promise((r) => setTimeout(r, 0));
  };
  const cached = () => [...stores.values()].flatMap((s) => [...s.keys()]);
  return { handlers, stores, navigate, cached };
}

describe("service worker (Phase 10 §3)", () => {
  it("caches the public shell, never a signed-in page or an API response", async () => {
    const w = load();
    await w.navigate("/ja/rcs/privacy");
    await w.navigate("/ja/org/cases/1");
    await w.navigate("/ja/research");
    await w.navigate("/en/cases");
    expect(w.cached()).toContain("/en/cases");
    expect(w.cached().some((p) => /\/(rcs|org|research)/.test(p))).toBe(false);
    let api = false;
    w.handlers.fetch({ request: { url: "https://cscs.test/api/v1/rcs/me", method: "GET", mode: "cors" }, respondWith: () => { api = true; } });
    expect(api).toBe(false);
  });
  it("drops every cache on logout and old cache versions on activation", async () => {
    const w = load();
    await w.navigate("/ja");
    w.stores.set("cscs-access-v1", new Map([["/ja/rcs", "private page"]]));
    let done: Promise<unknown> | undefined;
    w.handlers.activate({ waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect([...w.stores.keys()]).toEqual(["cscs-access-v2"]);
    w.handlers.message({ data: { type: "clear-private" }, waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    expect(w.stores.size).toBe(0);
  });
});
