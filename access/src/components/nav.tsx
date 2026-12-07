"use client";
import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";

function current(pathname: string, href: string, exact = false) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

type TopLabels = Record<"housing" | "appeal" | "cases" | "research" | "institutional" | "settings" | "rcs", string>;

export function TopNav(props: { lang: Lang; labels: TopLabels }) {
  return <Suspense fallback={<TopNavView {...props} p="" />}><TopNavLive {...props} /></Suspense>;
}

function TopNavLive(props: { lang: Lang; labels: TopLabels }) {
  return <TopNavView {...props} p={usePathname() ?? ""} />;
}

function TopNavView({ lang, labels, p }: { lang: Lang; labels: TopLabels; p: string }) {
  const items: [string, string][] = [
    [`/${lang}/housing`, labels.housing],
    [`/${lang}/appeal`, labels.appeal],
    [`/${lang}/cases`, labels.cases],
    [`/${lang}/research`, labels.research],
    [`/${lang}/institutional`, labels.institutional],
    [`/${lang}/rcs`, labels.rcs],
    [`/${lang}/settings`, labels.settings],
  ];
  return (
    <nav className="topnav" aria-label="main">
      {items.map(([href, label]) => (
        <Link key={href} href={href} aria-current={current(p, href) ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}

export function LangSwitch(props: { lang: Lang; other: Lang; label: string }) {
  return <Suspense fallback={<LangSwitchView {...props} p={`/${props.lang}`} />}><LangSwitchLive {...props} /></Suspense>;
}

function LangSwitchLive(props: { lang: Lang; other: Lang; label: string }) {
  return <LangSwitchView {...props} p={usePathname() ?? `/${props.lang}`} />;
}

function LangSwitchView({ lang, other, label, p }: { lang: Lang; other: Lang; label: string; p: string }) {
  const href = p.replace(new RegExp(`^/${lang}(?=/|$)`), `/${other}`);
  return <Link className="lang-switch" href={href} hrefLang={other} lang={other}>{label}</Link>;
}

const icons: Record<string, React.ReactNode> = {
  home: <path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z" />,
  housing: <path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6" />,
  appeal: <path d="M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h5" />,
  cases: <path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4" />,
  settings: <path d="M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />,
};

type BottomLabels = Record<"home" | "housing" | "appeal" | "cases" | "settings", string>;

export function BottomNav(props: { lang: Lang; labels: BottomLabels }) {
  return <Suspense fallback={<BottomNavView {...props} p="" />}><BottomNavLive {...props} /></Suspense>;
}

function BottomNavLive(props: { lang: Lang; labels: BottomLabels }) {
  return <BottomNavView {...props} p={usePathname() ?? ""} />;
}

function BottomNavView({ lang, labels, p }: { lang: Lang; labels: BottomLabels; p: string }) {
  const items: [string, string, string, boolean][] = [
    ["home", `/${lang}`, labels.home, true],
    ["housing", `/${lang}/housing`, labels.housing, false],
    ["appeal", `/${lang}/appeal`, labels.appeal, false],
    ["cases", `/${lang}/cases`, labels.cases, false],
    ["settings", `/${lang}/settings`, labels.settings, false],
  ];
  return (
    <nav className="bottomnav" aria-label="app">
      {items.map(([key, href, label, exact]) => (
        <Link key={key} href={href} aria-current={current(p, href, exact) ? "page" : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">{icons[key]}</svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
