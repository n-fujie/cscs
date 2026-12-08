"use client";
import { api } from "@/lib/client-api";
import type { Lang } from "@/lib/i18n";

/**
 * Ends the session and leaves nothing private behind on the device: the service worker drops its caches,
 * the response carries Clear-Site-Data: "cache", and navigation replaces history so Back does not show
 * the signed-in page. Records saved only on this device (Cases, Settings) are kept; they are the user's own.
 */
export async function signOut(lang: Lang) {
  await api("/api/v1/auth/logout", { method: "POST", body: {} });
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear-private" });
    if ("caches" in window) for (const k of await caches.keys()) await caches.delete(k);
    sessionStorage.clear();
  } catch { /* best effort */ }
  window.location.replace(`/${lang}/login`);
}

export function LogoutButton({ lang, label, className = "chip" }: { lang: Lang; label: string; className?: string }) {
  return <button type="button" className={className} onClick={() => signOut(lang)}>{label}</button>;
}
