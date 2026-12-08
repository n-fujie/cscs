import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import { PasswordTokenForm } from "@/components/password-token-form";

export async function generateMetadata({ params }: PageProps<"/[lang]/login/reset">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: lang === "ja" ? "パスワードの再設定" : "Reset your password", robots: { index: false }, referrer: "no-referrer" };
}

export default async function Page({ params }: PageProps<"/[lang]/login/reset">) {
  const { lang } = await pageLang(params);
  return (
    <div className="narrow" style={{ maxWidth: 440 }}>
      <h1>{lang === "ja" ? "パスワードの再設定" : "Reset your password"}</h1>
      <PasswordTokenForm lang={lang} mode="reset" />
    </div>
  );
}
