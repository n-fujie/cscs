import Link from "next/link";
import { pageLang } from "@/lib/page";
import { InstallButton } from "@/components/pwa";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang, d } = await pageLang(params);
  const h = d.home;
  const tiles: [string, readonly string[]][] = [
    [`/${lang}/housing`, h.tiles.housing],
    [`/${lang}/cases`, h.tiles.cases],
    [`/${lang}/appeal`, h.tiles.appeal],
    [`/${lang}/cases#clocks`, h.tiles.clocks],
    [`/${lang}/survey`, h.tiles.survey],
    [`/${lang}/governance`, h.tiles.governance],
  ];
  return (
    <>
      <p className="muted small" style={{ letterSpacing: ".18em", textTransform: "uppercase" }}>Credit Score Communism System</p>
      <h1>{h.title}</h1>
      <p className="lead">{h.lead}</p>
      <p className="thesis">{d.common.thesis}{lang === "ja" && <><br /><span className="small muted">{d.common.thesisLocal}</span></>}</p>
      <div className="grid grid-3" style={{ marginTop: 24 }}>
        {tiles.map(([href, [title, sub]]) => (
          <Link key={href} href={href} className="tile"><strong>{title}</strong><span>{sub}</span></Link>
        ))}
      </div>
      <p className="notice small">{h.privacyNote}</p>
      <h2>{h.more}</h2>
      <ul className="list-plain">
        <li><Link href={`/${lang}/guarantee`}>{h.moreLinks.guarantee}</Link> <span className="badge synthetic">{d.common.syntheticBadge}</span></li>
        <li><Link href={`/${lang}/research`}>{h.moreLinks.research}</Link> <span className="badge synthetic">{d.common.syntheticBadge}</span></li>
        <li><Link href={`/${lang}/problems`}>{h.moreLinks.problems}</Link></li>
        <li><Link href={`/${lang}/institutional`}>{h.moreLinks.institutional}</Link> <span className="badge">{d.common.demoBadge}</span></li>
        <li><a href="https://philpapers.org/rec/FUJCSC" rel="noopener" target="_blank">{h.moreLinks.paper}</a></li>
        <li><a href="https://cscs.platodesignlab.com" rel="noopener">{h.moreLinks.site}</a></li>
      </ul>
      <h2>{h.install}</h2>
      <p className="muted small">{h.installHint}</p>
      <InstallButton label={h.install} installedLabel={d.settings.installed} fallback={d.settings.installUnavailable} />
    </>
  );
}
