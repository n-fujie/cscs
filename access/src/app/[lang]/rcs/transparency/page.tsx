import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { myInvitations, transparency } from "@/lib/rcs/security";
import { label, labels, rcsLang, short, when } from "@/lib/rcs/ui";
import { p2Dict } from "@/lib/rcs/i18n-p2";
import { InviteForm } from "@/components/rcs/invite-form";

async function Transparency({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const s = p2Dict(lang).sec;
  const [tr, inv] = await Promise.all([transparency(), myInvitations(me.id)]);
  return (
    <>
      <h1>{s.title}</h1>
      <div className="grid grid-2">
        <section className="card">
          <p><strong>{s.signup}:</strong> {label(s.signup_, tr.signupMode)}</p>
          <p><strong>{s.admins}:</strong> {tr.platformAdmins}</p>
          <p><strong>{s.adminAccess}:</strong> {s.adminAccessText}</p>
          <p><strong>{s.ledger}:</strong> {tr.ledger.entries} {s.entries} · {s.head}: <span className="mono">{short(tr.ledger.head)}</span></p>
        </section>
        <section className="card">
          <h2 className="rcs-form-title">{s.rate}</h2>
          <ul className="small">{Object.entries(tr.rateLimits).map(([k, v]) => <li key={k}>{k}: {JSON.stringify(v)}</li>)}</ul>
        </section>
      </div>
      <h2>{s.limits}</h2>
      <ul>{s.limitsText.map((l) => <li key={l} className="small">{l}</li>)}</ul>
      <h2>{s.privilege}</h2>
      {tr.privilegeChanges.length === 0 ? <p className="muted">—</p> : (
        <div className="table-wrap"><table className="table small"><tbody>{tr.privilegeChanges.map((c) => (
          <tr key={c.id}><td>{when(c.at, lang)}</td><td>{c.handle ? `@${c.handle}` : "—"}</td><td>{c.old_role ?? "—"} → {c.new_role ?? "—"}</td><td>{String(c.old_disabled)} → {String(c.new_disabled)}</td><td className="mono">{c.db_user}</td></tr>
        ))}</tbody></table></div>
      )}
      <h2>{s.invites}</h2>
      {inv.length === 0 ? <p className="muted">—</p> : (
        <ul className="small">{(inv as { id: string; note: string | null; expires_at: Date; used_at: Date | null; used_by_handle: string | null }[]).map((i) => (
          <li key={i.id}>{i.note ?? "—"} · {i.used_at ? `${s.used} @${i.used_by_handle ?? "—"}` : `${s.unused} · ${s.expires} ${when(i.expires_at, lang)}`}</li>
        ))}</ul>
      )}
      <InviteForm labels={labels(t, s.invite)} title={s.invite} noteLabel={s.note} codeLabel={s.code} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/transparency">) {
  return <Suspense fallback={<p className="muted">…</p>}><Transparency params={params} /></Suspense>;
}
