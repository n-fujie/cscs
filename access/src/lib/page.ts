import { notFound } from "next/navigation";
import { dict, isLang, type Lang } from "@/lib/i18n";

/** Resolves and validates the [lang] param for a page. */
export async function pageLang(params: Promise<{ lang: string }>): Promise<{ lang: Lang; d: ReturnType<typeof dict> }> {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return { lang, d: dict(lang) };
}
