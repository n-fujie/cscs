import type { Metadata } from "next";
import { pageLang } from "@/lib/page";
import Link from "next/link";
import { LoginForm } from "@/components/login-form";

export async function generateMetadata({ params }: PageProps<"/[lang]/login">): Promise<Metadata> {
  const { d } = await pageLang(params);
  return { title: d.login.title, robots: { index: false } };
}

export default async function LoginPage({ params }: PageProps<"/[lang]/login">) {
  const { lang, d } = await pageLang(params);
  return (
    <div className="narrow" style={{ maxWidth: 440 }}>
      <p><span className="badge">{d.common.demoBadge}</span></p>
      <h1>{d.login.title}</h1>
      <LoginForm lang={lang} t={d.login} common={d.common} />
      <p className="small"><Link href={`/${lang}/login/reset`}>{lang === "ja" ? "パスワードを忘れた場合" : "Forgot your password?"}</Link></p>
    </div>
  );
}
