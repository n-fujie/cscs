import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import type { PoDict } from "@/lib/protection/i18n";

/** Sub-navigation for the Book IV pages. Research mode: RCS members only. */
export function PoNav({ lang, d, active }: { lang: Lang; d: PoDict; active: keyof PoDict["nav"] | null }) {
  const base = `/${lang}/rcs/protection`;
  return (
    <>
      <nav aria-label={d.nav.overview} className="chips">
        {(Object.keys(d.nav) as (keyof PoDict["nav"])[]).map((k) => (
          <Link key={k} href={k === "overview" ? base : `${base}/${k}`} className="chip" aria-current={k === active ? "page" : undefined}>{d.nav[k]}</Link>
        ))}
      </nav>
      <p className="notice small" role="note">{d.research}</p>
    </>
  );
}
