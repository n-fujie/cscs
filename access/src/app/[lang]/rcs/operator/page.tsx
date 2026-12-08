import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { rolesDict } from "@/lib/rcs/roles";

async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await rcsLang(params);
  await memberPage(lang);
  const d = rolesDict(lang).op;
  return (
    <>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      <div className="grid grid-2">{d.items.map(([href, title, text]) => (
        <Link key={href} href={`/${lang}/rcs/${href}`} className="card"><strong>{title}</strong><p className="small">{text}</p></Link>
      ))}</div>
      <p className="small">{d.org} <Link href={`/${lang}/institutional`}>{d.orgLink}</Link></p>
    </>
  );
}
export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Home params={params} /></Suspense>;
}
