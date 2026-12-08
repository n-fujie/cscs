import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import type { RsDict } from "@/lib/rsrs/i18n";

/** Sub-navigation for the Book V pages. Research mode: RCS members only. */
export function RsNav({ lang, d, active }: { lang: Lang; d: RsDict; active: keyof RsDict["nav"] | null }) {
  const base = `/${lang}/rcs/rsrs`;
  return (
    <>
      <nav aria-label={d.nav.overview} className="chips">
        {(Object.keys(d.nav) as (keyof RsDict["nav"])[]).map((k) => (
          <Link key={k} href={k === "overview" ? base : `${base}/${k}`} className="chip" aria-current={k === active ? "page" : undefined}>{d.nav[k]}</Link>
        ))}
      </nav>
      <p className="notice small" role="note">{d.research}</p>
    </>
  );
}
