import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import { PasswordTokenForm } from "@/components/password-token-form";

export async function generateMetadata({ params }: PageProps<"/[lang]/login/accept">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: lang === "ja" ? "招待を受ける" : "Accept your invitation", robots: { index: false }, referrer: "no-referrer" };
}

export default async function Page({ params }: PageProps<"/[lang]/login/accept">) {
  const { lang } = await pageLang(params);
  return (
    <div className="narrow" style={{ maxWidth: 440 }}>
      <h1>{lang === "ja" ? "招待を受ける" : "Accept your invitation"}</h1>
      <PasswordTokenForm lang={lang} mode="accept" />
    </div>
  );
}
