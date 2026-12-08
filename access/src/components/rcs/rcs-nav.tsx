"use client";
import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { audienceOf, type Audience } from "@/lib/rcs/roles";

type Item = { key: string; label: string; phase2?: boolean };
export type NavGroup = { key: Audience; label: string; items: Item[] };
type Props = { lang: Lang; groups: NavGroup[]; p2: string; note: string };

/** Two rows: the audience views (spec §11), then the sections of the current view. */
export function RcsNav(props: Props) {
  return <Suspense fallback={<View {...props} p="" />}><Live {...props} /></Suspense>;
}

function Live(props: Props) {
  return <View {...props} p={usePathname() ?? ""} />;
}

function View({ lang, groups, p2, note, p }: Props & { p: string }) {
  const base = `/${lang}/rcs`;
  const href = (key: string) => (key === "dashboard" ? base : `${base}/${key}`);
  const current = audienceOf(p, lang);
  const group = groups.find((g) => g.key === current) ?? groups[0];
  return (
    <>
      <nav aria-label="RCS views" className="chips rcs-audiences" title={note}>
        {groups.map((g) => (
          <Link key={g.key} href={href(g.items[0].key)} className="chip" aria-current={g.key === current ? "true" : undefined}>{g.label}</Link>
        ))}
      </nav>
      <nav aria-label={group.label} className="chips rcs-nav">
        {group.items.map((it) => {
          const h = href(it.key);
          const active = it.key === "dashboard" ? p === base : p === h || p.startsWith(h + "/");
          return (
            <Link key={it.key} href={h} className={it.phase2 ? "chip rcs-p2" : "chip"} aria-current={active ? "page" : undefined} title={it.phase2 ? p2 : undefined}>
              {it.label}{it.phase2 && <span className="sr-only"> ({p2})</span>}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
