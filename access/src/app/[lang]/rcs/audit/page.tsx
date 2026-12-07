import { Phase2 } from "@/components/rcs/phase2";
import { rcsLang } from "@/lib/rcs/ui";

export default async function Page({ params }: PageProps<"/[lang]/rcs/audit">) {
  const { t } = await rcsLang(params);
  return <Phase2 t={t} k="audit" title={t.nav.audit} />;
}
