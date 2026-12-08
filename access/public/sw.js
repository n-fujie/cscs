// CSCS Access service worker: offline shell for the device-only features.
// Only the public pages listed in SHELL and static assets are cached. Signed-in pages (research records,
// organisation data, accounts) and every API response are never cached, so nothing private is left in the
// cache after logout or on a shared phone. Logout also asks this worker to drop every cache.
const CACHE = "cscs-access-v2";
const SHELL = ["/ja", "/en", "/ja/cases", "/en/cases", "/ja/appeal", "/en/appeal", "/ja/housing", "/en/housing", "/ja/settings", "/en/settings"];
const SHELL_SET = new Set(SHELL);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  // Older caches (v1 cached every visited page) are deleted.
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "clear-private") {
    e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
  }
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  if (e.request.mode === "navigate") {
    const publicShell = SHELL_SET.has(url.pathname) && !url.search;
    e.respondWith(fetch(e.request).then((res) => {
      if (publicShell && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => (publicShell ? caches.match(e.request) : Promise.resolve(undefined)).then((hit) => hit || caches.match(url.pathname.startsWith("/en") ? "/en" : "/ja"))));
  }
});
