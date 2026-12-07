import { notFound } from "next/navigation";
import { isLang, type Lang } from "@/lib/i18n";
import { dateTime } from "@/lib/format";
import { rcsDict, type RcsDict } from "./i18n";
import type { FormLabels } from "@/components/rcs/action-form";

export async function rcsLang(params: Promise<{ lang: string }>): Promise<{ lang: Lang; t: RcsDict }> {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return { lang, t: rcsDict(lang) };
}

export function labels(t: RcsDict, submit?: string): FormLabels {
  return { submit: submit ?? t.common.submit, busy: t.common.busy, error: t.common.error, errors: t.errors };
}

export function opts(m: Record<string, string>): [string, string][] {
  return Object.entries(m);
}

export function when(d: string | Date | null | undefined, lang: Lang): string {
  return d ? dateTime(d, lang) : "—";
}

export function label<T extends Record<string, string>>(m: T, k: string | null | undefined): string {
  return k ? (m as Record<string, string>)[k] ?? k : "—";
}

export const short = (h: string | null | undefined) => (h ? `${h.slice(0, 12)}…${h.slice(-6)}` : "—");
