import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import "../globals.css";
import { dict, isLang, LANGS, otherLang } from "@/lib/i18n";
import { TopNav, BottomNav, LangSwitch } from "@/components/nav";
import { PwaRegister } from "@/components/pwa";
import { rcsDict } from "@/lib/rcs/i18n";
import { Suspense } from "react";
import { ModeBanner } from "@/components/mode-banner";

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const d = dict(lang);
  return {
    title: { default: d.meta.title, template: `%s · ${d.meta.title}` },
    description: d.meta.description,
    manifest: "/manifest.webmanifest",
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "CSCS Access", statusBarStyle: "default" },
    formatDetection: { telephone: false },
    alternates: { languages: { ja: "/ja", en: "/en" } },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1110" },
  ],
};

// Applies the saved theme and text size before first paint, so there is no flash.
const prefsScript = `try{var p=JSON.parse(localStorage.getItem('cscs-access:prefs')||'{}');if(p.theme&&p.theme!=='system')document.documentElement.dataset.theme=p.theme;if(p.text==='large')document.documentElement.dataset.text='large'}catch(e){}`;

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const d = dict(lang);
  const nav = d.nav;
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prefsScript }} />
      </head>
      <body>
        <a href="#main" className="skip">{lang === "ja" ? "本文へ移動" : "Skip to content"}</a>
        <header className="topbar">
          <div className="topbar-inner">
            <Link href={`/${lang}`} className="brand">
              <img src="/icons/cscs-mark.png" alt="" width={26} height={26} className="mark-img" />
              <span>CSCS Access <small>{d.common.brand}</small></span>
            </Link>
            <TopNav lang={lang} labels={{ housing: nav.housing, appeal: nav.appeal, cases: nav.cases, research: nav.research, institutional: nav.institutional, settings: nav.settings, rcs: rcsDict(lang).short }} />
            <LangSwitch lang={lang} other={otherLang(lang)} label={d.common.switchTo} />
          </div>
        </header>
        <div className="banner" role="note"><div>{d.common.researchBanner}</div></div>
        <Suspense fallback={null}><ModeBanner lang={lang} /></Suspense>
        <main id="main" className="page">{children}</main>
        <footer className="footer">
          <div className="footer-inner">
            <span>© 2026 CSCS — Credit Score Communism System</span>
            <Link href={`/${lang}/privacy`}>{d.legal.privacy}</Link>
            <Link href={`/${lang}/terms`}>{d.legal.terms}</Link>
            <Link href={`/${lang}/problems`}>{d.home.moreLinks.problems}</Link>
            <Link href={`/${lang}/institutional`}>{nav.institutional}</Link>
            <Link href={`/${lang}/rcs`}>{rcsDict(lang).name}</Link>
            <a href="https://cscs.platodesignlab.com" rel="noopener">{d.home.moreLinks.site}</a>
          </div>
        </footer>
        <BottomNav lang={lang} labels={{ home: nav.home, housing: nav.housing, appeal: nav.appeal, cases: nav.cases, settings: nav.settings }} />
        <PwaRegister />
      </body>
    </html>
  );
}
