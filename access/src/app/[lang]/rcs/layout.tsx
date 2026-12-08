import type { Metadata } from "next";
import { Suspense } from "react";
import { RcsNav, type NavGroup } from "@/components/rcs/rcs-nav";
import { LogoutButton } from "@/components/logout-button";
import { memberOrNull } from "@/lib/rcs/auth";
import type { Lang } from "@/lib/i18n";
import { rcsLang } from "@/lib/rcs/ui";
import { AUDIENCES, AUDIENCE_ITEMS, rolesDict } from "@/lib/rcs/roles";

export async function generateMetadata({ params }: LayoutProps<"/[lang]/rcs">): Promise<Metadata> {
  const { t } = await rcsLang(params);
  // Research records: not indexed, not for AI training.
  return { title: t.name, robots: { index: false, follow: false, nocache: true, "max-snippet": 0 }, other: { robots: "noai, noimageai" } };
}

export default async function RcsLayout({ children, params }: LayoutProps<"/[lang]/rcs">) {
  const { lang, t } = await rcsLang(params);
  const r = rolesDict(lang);
  const label: Record<string, string> = { ...t.nav, technician: r.technicianHome, operator: r.operatorHome, "research-mode": r.researchHome, integration: r.integration, account: r.account, "ai-assist": lang === "ja" ? "ローカルAI補助" : "Local AI assistance", iros: "IROS", reproduction: lang === "ja" ? "数値再現" : "Reproduction", schedules: lang === "ja" ? "別表A・B" : "Schedules A–B" };
  const groups: NavGroup[] = AUDIENCES.map((a) => ({ key: a, label: r.aud_[a], items: AUDIENCE_ITEMS[a].map((key) => ({ key, label: label[key] ?? key })) }));
  return (
    <div className="rcs">
      <div className="spread rcs-head">
        <span className="rcs-kicker">CSCS · {t.name}</span>
        <span className="row" style={{ gap: 8 }}>
          <span className="badge">{t.common.synthetic}</span>
          <Suspense fallback={null}><RcsSignOut lang={lang} /></Suspense>
        </span>
      </div>
      <p className="notice small" role="note">{t.banner}</p>
      <RcsNav lang={lang} groups={groups} p2={t.phase2} note={r.audNote} />
      {children}
    </div>
  );
}

/** Shown only to a signed-in member (read per request). */
async function RcsSignOut({ lang }: { lang: Lang }) {
  const m = await memberOrNull();
  return m ? <LogoutButton lang={lang} label={lang === "ja" ? "ログアウト" : "Sign out"} /> : null;
}
