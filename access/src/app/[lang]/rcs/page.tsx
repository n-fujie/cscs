import Link from "next/link";
import { Suspense } from "react";
import { memberOrNull } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { q1 } from "@/lib/db";
import type { Lang } from "@/lib/i18n";
import type { RcsDict } from "@/lib/rcs/i18n";

async function Dashboard({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const m = await memberOrNull();
  if (!m) return <Landing lang={lang} t={t} />;
  const me = m.me.id;
  const s = await q1<{ mine: number; open_on_mine: number; to_verify: number; proposals: number }>(
    `select (select count(*)::int from rcs_works where owner_id = $1) mine,
            (select count(*)::int from rcs_verification_requests vr join rcs_works w on w.id = vr.work_id where w.owner_id = $1 and vr.status = 'open') open_on_mine,
            (select count(*)::int from rcs_verification_requests vr join rcs_works w on w.id = vr.work_id
              where vr.status = 'open' and w.owner_id <> $1 and w.visibility in ('members','public')
                and not exists (select 1 from rcs_verifications v where v.request_id = vr.id and v.verifier_id = $1)) to_verify,
            (select count(*)::int from rcs_proposals where status in ('deliberation','trial')) proposals`, [me]);
  const tiles: [string, number, string][] = [
    [t.dash.mine, s!.mine, "registry"], [t.dash.openOnMine, s!.open_on_mine, "verification"], [t.dash.toVerify, s!.to_verify, "verification"], [t.dash.proposals, s!.proposals, "governance"],
  ];
  return (
    <>
      <h1>{t.nav.dashboard}</h1>
      <p className="muted small">{m.me.display_name} · @{m.me.handle}{m.me.affiliation ? ` · ${m.me.affiliation}` : ""}</p>
      <p className="rcs-question">{t.question}</p>
      <div className="grid grid-3">
        {tiles.map(([l, v, href]) => <Link key={l} className="tile" href={`/${lang}/rcs/${href}`}><span>{l}</span><strong className="stat">{v}</strong></Link>)}
      </div>
      <Phases t={t} />
    </>
  );
}

function Phases({ t }: { t: RcsDict }) {
  return (
    <>
      <h2>{t.dash.phases}</h2>
      <ul className="details-list small">
        <li><span className="state solid">Phase 1</span> {t.dash.phase1}</li>
        <li><span className="state dim">Phase 2</span> {t.dash.phase2}</li>
        <li><span className="state dim">Phase 3</span> {t.dash.phase3}</li>
      </ul>
    </>
  );
}

function Landing({ lang, t }: { lang: Lang; t: RcsDict }) {
  return (
    <>
      <h1>{t.name}</h1>
      <p className="rcs-question">{t.question}</p>
      <p className="lead">{t.landing.what}</p>
      <p className="thesis">{t.landing.not}</p>
      <div className="row">
        <Link className="btn" href={`/${lang}/rcs/join`}>{t.landing.join}</Link>
        <Link className="btn secondary" href={`/${lang}/login`}>{t.landing.login}</Link>
        <Link className="btn ghost" href={`/${lang}/rcs/governance`}>{t.landing.rules}</Link>
      </div>
      <Phases t={t} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs">) {
  return <Suspense fallback={<p className="muted">…</p>}><Dashboard params={params} /></Suspense>;
}
