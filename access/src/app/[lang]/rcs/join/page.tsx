import Link from "next/link";
import { ActionForm } from "@/components/rcs/action-form";
import { labels, rcsLang } from "@/lib/rcs/ui";

export default async function Page({ params }: PageProps<"/[lang]/rcs/join">) {
  const { lang, t } = await rcsLang(params);
  const j = t.join;
  return (
    <div className="narrow">
      <h1>{j.title}</h1>
      <p className="small muted">{j.note}</p>
      <ActionForm endpoint="/api/v1/rcs/signup" labels={labels(t, j.submit)} done={j.done} fields={[
        { name: "email", label: j.email, type: "email", required: true },
        { name: "password", label: j.password, type: "password", required: true },
        { name: "displayName", label: j.displayName, type: "text", required: true, maxLength: 80 },
        { name: "handle", label: j.handle, type: "text", required: true, maxLength: 40 },
        { name: "affiliation", label: j.affiliation, type: "text", maxLength: 160 },
      ]} />
      <p><Link href={`/${lang}/login`}>{t.landing.login}</Link></p>
    </div>
  );
}
