import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import { SettingsPanel } from "@/components/settings-panel";
import { InstallButton } from "@/components/pwa";
import Link from "next/link";

export async function generateMetadata({ params }: PageProps<"/[lang]/settings">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.settings.title };
}

export default async function SettingsPage({ params }: PageProps<"/[lang]/settings">) {
  const { lang, d } = await pageLang(params);
  return (
    <div className="narrow">
      <h1>{d.settings.title}</h1>
      <h2>{d.common.language}</h2>
      <div className="row">
        <Link className={`btn sm ${lang === "ja" ? "" : "ghost"}`} href="/ja/settings" hrefLang="ja">日本語</Link>
        <Link className={`btn sm ${lang === "en" ? "" : "ghost"}`} href="/en/settings" hrefLang="en">English</Link>
      </div>
      <SettingsPanel t={d.settings} common={d.common} />
      <h2>{d.settings.install}</h2>
      <InstallButton label={d.settings.install} installedLabel={d.settings.installed} fallback={d.settings.installUnavailable} />
      <h2>{d.nav.institutional}</h2>
      <p><Link href={`/${lang}/login`}>{d.nav.login}</Link></p>
    </div>
  );
}
