"use client";
import { signOut } from "@/components/logout-button";
import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";

type Props = { lang: Lang; labels: Record<"dashboard" | "cases" | "guarantees" | "recourse" | "governance" | "research" | "settings", string>; logout: string };

export function OrgNav(props: Props) {
  return <Suspense fallback={<OrgNavView {...props} p="" />}><OrgNavLive {...props} /></Suspense>;
}

function OrgNavLive(props: Props) {
  return <OrgNavView {...props} p={usePathname() ?? ""} />;
}

function OrgNavView({ lang, labels, logout, p }: Props & { p: string }) {
  const base = `/${lang}/org`;
  const items: [string, string][] = [
    [base, labels.dashboard],
    [`${base}/cases`, labels.cases],
    [`${base}/guarantees`, labels.guarantees],
    [`${base}/recourse`, labels.recourse],
    [`${base}/governance`, labels.governance],
    [`${base}/research`, labels.research],
    [`${base}/settings`, labels.settings],
  ];
  return (
    <nav aria-label="institutional" className="chips" style={{ margin: "8px 0 20px" }}>
      {items.map(([href, label]) => {
        const active = href === base ? p === base : p === href || p.startsWith(href + "/");
        return <Link key={href} href={href} className="chip" aria-current={active ? "page" : undefined} aria-pressed={active}>{label}</Link>;
      })}
      <button className="chip" onClick={() => signOut(lang)}>{logout}</button>
    </nav>
  );
}
