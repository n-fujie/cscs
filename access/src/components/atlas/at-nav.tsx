import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import type { QaDict } from "@/lib/atlas/i18n";

/** Sub-navigation for the Book VI pages. Research mode: RCS members only. */
export function AtNav({ lang, d, active }: { lang: Lang; d: QaDict; active: keyof QaDict["nav"] | null }) {
  const base = `/${lang}/rcs/atlas`;
  return (
    <>
      <nav aria-label={d.nav.overview} className="chips">
        {(Object.keys(d.nav) as (keyof QaDict["nav"])[]).map((k) => (
          <Link key={k} href={k === "overview" ? base : `${base}/${k}`} className="chip" aria-current={k === active ? "page" : undefined}>{d.nav[k]}</Link>
        ))}
      </nav>
      <p className="notice small" role="note">{d.research}</p>
    </>
  );
}
