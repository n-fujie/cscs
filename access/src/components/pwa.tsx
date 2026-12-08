"use client";
import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function PwaRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    // A signed-in page restored from the back/forward cache (e.g. Back after logout, or reopening the
    // home-screen app) is reloaded, so the server decides again whether it may be shown.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted && /^\/(ja|en)\/(rcs|org|research)(\/|$)/.test(location.pathname)) location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return null;
}

/** Shows an install button when the browser offers one; otherwise explains how to add to the home screen. */
export function InstallButton({ label, installedLabel, fallback }: { label: string; installedLabel: string; fallback: string }) {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (installed) return <p className="muted small">{installedLabel}</p>;
  if (!evt) return <p className="muted small">{fallback}</p>;
  return (
    <button className="btn secondary" onClick={async () => { await evt.prompt(); setEvt(null); }}>
      {label}
    </button>
  );
}
