import { Suspense } from "react";
import { redirect } from "next/navigation";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";

async function Me({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await rcsLang(params);
  const { me } = await memberPage(lang);
  redirect(`/${lang}/rcs/profile/${me.handle}`);
  return null;
}

export default function Page({ params }: PageProps<"/[lang]/rcs/profile">) {
  return <Suspense fallback={<p className="muted">…</p>}><Me params={params} /></Suspense>;
}
