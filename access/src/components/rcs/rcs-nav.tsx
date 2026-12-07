"use client";
import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";

type Item = { key: string; label: string; phase2?: boolean };

export function RcsNav(props: { lang: Lang; items: Item[]; p2: string }) {
  return <Suspense fallback={<View {...props} p="" />}><Live {...props} /></Suspense>;
}

function Live(props: { lang: Lang; items: Item[]; p2: string }) {
  return <View {...props} p={usePathname() ?? ""} />;
}

function View({ lang, items, p2, p }: { lang: Lang; items: Item[]; p2: string; p: string }) {
  const base = `/${lang}/rcs`;
  return (
    <nav aria-label="Research Credit Sharing" className="chips rcs-nav">
      {items.map((it) => {
        const href = it.key === "dashboard" ? base : `${base}/${it.key}`;
        const active = it.key === "dashboard" ? p === base : p === href || p.startsWith(href + "/");
        return (
          <Link key={it.key} href={href} className={it.phase2 ? "chip rcs-p2" : "chip"} aria-current={active ? "page" : undefined} aria-pressed={active} title={it.phase2 ? p2 : undefined}>
            {it.label}{it.phase2 && <span className="sr-only"> ({p2})</span>}
          </Link>
        );
      })}
    </nav>
  );
}
