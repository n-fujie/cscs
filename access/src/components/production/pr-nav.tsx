import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import type { PrDict } from "@/lib/production/i18n";

/** Sub-navigation for the Book III pages. Research mode: RCS members only. */
export function PrNav({ lang, d, active }: { lang: Lang; d: PrDict; active: keyof PrDict["nav"] | null }) {
  const base = `/${lang}/rcs/production`;
  return (
    <>
      <nav aria-label={d.nav.overview} className="chips">
        {(Object.keys(d.nav) as (keyof PrDict["nav"])[]).map((k) => (
          <Link key={k} href={k === "overview" ? base : `${base}/${k}`} className="chip" aria-current={k === active ? "page" : undefined}>{d.nav[k]}</Link>
        ))}
      </nav>
      <p className="notice small" role="note">{d.research}</p>
    </>
  );
}
