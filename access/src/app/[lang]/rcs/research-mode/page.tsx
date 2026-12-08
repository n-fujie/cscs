import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { rolesDict } from "@/lib/rcs/roles";

async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await rcsLang(params);
  await memberPage(lang);
  const d = rolesDict(lang).rm;
  return (
    <>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      {d.groups.map(([title, links]) => (
        <section key={title} className="card">
          <h2>{title}</h2>
          <ul>{links.map(([href, text]) => <li key={href}><Link href={`/${lang}/rcs/${href}`}>{text}</Link></li>)}</ul>
        </section>
      ))}
      <p className="small muted">{d.evidence}</p>
    </>
  );
}
export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Home params={params} /></Suspense>;
}
