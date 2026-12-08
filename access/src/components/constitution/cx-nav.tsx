import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import type { CxDict } from "@/lib/constitution/i18n";

/** Sub-navigation for the Book VII pages. Research mode: shown to RCS members only. */
export function CxNav({ lang, d, active }: { lang: Lang; d: CxDict; active: keyof CxDict["nav"] }) {
  const base = `/${lang}/rcs/constitution`;
  return (
    <>
      <nav aria-label={d.nav.overview} className="chips">
        {(Object.keys(d.nav) as (keyof CxDict["nav"])[]).map((k) => (
          <Link key={k} href={k === "overview" ? base : `${base}/${k}`} className="chip" aria-current={k === active ? "page" : undefined}>{d.nav[k]}</Link>
        ))}
      </nav>
      <p className="notice small" role="note">{d.research}</p>
    </>
  );
}
