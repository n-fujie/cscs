import type { Metadata } from "next";
import { RcsNav } from "@/components/rcs/rcs-nav";
import { rcsLang } from "@/lib/rcs/ui";

export async function generateMetadata({ params }: LayoutProps<"/[lang]/rcs">): Promise<Metadata> {
  const { t } = await rcsLang(params);
  // Research records: not indexed, not for AI training.
  return { title: t.name, robots: { index: false, follow: false, nocache: true, "max-snippet": 0 }, other: { robots: "noai, noimageai" } };
}

export default async function RcsLayout({ children, params }: LayoutProps<"/[lang]/rcs">) {
  const { lang, t } = await rcsLang(params);
  const n = t.nav;
  const items = [
    { key: "dashboard", label: n.dashboard }, { key: "registry", label: n.registry }, { key: "evidence", label: n.evidence }, { key: "graph", label: n.graph },
    { key: "verification", label: n.verification }, { key: "audit", label: n.audit }, { key: "opportunities", label: n.opportunities },
    { key: "guarantees", label: n.guarantees }, { key: "rdt", label: n.rdt }, { key: "governance", label: n.governance }, { key: "constitution", label: n.constitution }, { key: "rsrs", label: n.rsrs }, { key: "production", label: n.production }, { key: "protection", label: n.protection }, { key: "atlas", label: n.atlas }, { key: "simulator", label: n.simulator },
    { key: "profile", label: n.profile }, { key: "privacy", label: n.privacy }, { key: "transparency", label: n.transparency },
  ];
  return (
    <div className="rcs">
      <div className="spread rcs-head">
        <span className="rcs-kicker">CSCS · {t.name}</span>
        <span className="badge">{t.common.synthetic}</span>
      </div>
      <p className="notice small" role="note">{t.banner}</p>
      <RcsNav lang={lang} items={items} p2={t.phase2} />
      {children}
    </div>
  );
}
