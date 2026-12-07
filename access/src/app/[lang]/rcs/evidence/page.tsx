import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { myEvidence } from "@/lib/rcs/works";
import { label, rcsLang, when } from "@/lib/rcs/ui";
import { LedgerCheck } from "@/components/rcs/ledger-check";

async function Vault({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const ev = await myEvidence(me.id);
  const e = t.enums;
  return (
    <>
      <h1>{t.ev.title}</h1>
      <p className="lead">{t.ev.classesNote}</p>
      <div className="legend">{Object.values(e.evClass).map((c) => <span key={c} className="state">{c}</span>)}</div>
      <h2>{t.ev.ledger}</h2>
      <LedgerCheck t={{ check: t.ev.ledgerCheck, intact: t.ev.intact, broken: t.ev.broken, mismatches: t.ev.mismatches, none: t.ev.none, busy: t.common.busy, error: t.common.error }} />
      <h2>{t.ev.mine}</h2>
      {ev.length === 0 ? <p className="muted">{t.reg.none}</p> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{t.ev.class}</th><th>{t.ev.kind}</th><th>{t.reg.description}</th><th>{t.ev.recorded}</th><th>{t.ev.independentTs}</th></tr></thead>
          <tbody>{ev.map((x) => (
            <tr key={x.id}>
              <td>{label(e.evClass, x.evidence_class)}</td>
              <td>{label(e.evKind, x.kind)}{x.withdrawn_at && <> <span className="state dim">{t.ev.withdraw}</span></>}</td>
              <td><Link href={`/${lang}/rcs/registry/${x.work_id}`}>{x.work_title}</Link><div className="small">{x.description}</div></td>
              <td className="small">{when(x.recorded_at, lang)}</td>
              <td className="small">{x.ts_authority ? `${x.ts_authority} · ${when(x.ts_value, lang)}` : "—"}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      <p className="small muted">{t.reg.disclaimer}</p>
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/evidence">) {
  return <Suspense fallback={<p className="muted">…</p>}><Vault params={params} /></Suspense>;
}
