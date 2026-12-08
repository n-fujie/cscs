import { Suspense } from "react";
import { cookies } from "next/headers";
import { memberPage } from "@/lib/rcs/auth";
import { labels, rcsLang, when } from "@/lib/rcs/ui";
import { ActionButton, ActionForm, type FormLabels } from "@/components/rcs/action-form";
import { CheckpointTool } from "@/components/rcs/checkpoint-tool";
import { accountDict } from "@/lib/rcs/i18n-account";
import { myInvitations, onboardingState } from "@/lib/rcs/security";
import { listSessions, SESSION_COOKIE } from "@/lib/auth/session";

async function Account({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { user, me } = await memberPage(lang);
  const d = accountDict(lang);
  const L = (submit?: string): FormLabels => { const b = labels(t, submit); return { ...b, errors: { ...b.errors, ...d.err_ } }; };
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const [s, sessions, inv] = await Promise.all([onboardingState(me.id, user.id), listSessions(user.id, token), myInvitations(me.id)]);
  return (
    <>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      <section className="card">
        <h2>{d.gates}</h2>
        <p className="small">{s.gates ? d.gatesOn : d.gatesOff}</p>
        <p className={s.canParticipate ? "notice good small" : "notice small"} role="status"><strong>{s.canParticipate ? d.can : d.cannot}</strong></p>
      </section>

      <section className="card">
        <h2>{d.email}: {s.emailVerified ? d.verified : d.notVerified}</h2>
        {!s.emailVerified && (
          <>
            <p className="small muted">{d.emailHelp}</p>
            <ActionForm endpoint="/api/v1/rcs/onboarding/email" labels={L(d.confirm)} fields={[{ name: "token", label: d.code, type: "text", required: true }]} />
            <ActionButton endpoint="/api/v1/rcs/onboarding/email/resend" body={{}} label={d.resend} labels={L()} />
          </>
        )}
      </section>

      <section className="card">
        <h2>{d.consent}</h2>
        <p className="small">{s.consent && s.consentCurrent ? `${d.consentVersion} ${s.consent.version} · ${d.consentGiven} ${when(s.consent.given_at, lang)}` : d.consentNone}</p>
        <ActionForm endpoint="/api/v1/rcs/onboarding/consent" labels={L(d.give)} fixed={{ version: s.consentVersion }} nest={{ scopes: ["records", "verification", "research"] }} fields={[
          { name: "records", label: d.scopeRecords, type: "checkbox", defaultValue: !!s.consent?.scopes?.records },
          { name: "verification", label: d.scopeVerification, type: "checkbox", defaultValue: !!s.consent?.scopes?.verification },
          { name: "research", label: d.scopeResearch, type: "checkbox", defaultValue: !!s.consent?.scopes?.research },
        ]} />
        {s.consent && <ActionButton endpoint="/api/v1/rcs/onboarding/consent" method="DELETE" body={{}} label={d.withdraw} labels={L()} />}
      </section>

      <section className="card">
        <h2>{d.sessions}</h2>
        <table className="small"><thead><tr><th>{d.agent}</th><th>{d.lastSeen}</th><th>{d.ends}</th><th></th></tr></thead>
          <tbody>{sessions.map((x) => (
            <tr key={x.id}><td>{x.userAgent?.slice(0, 60) ?? "—"}{x.current ? <strong> ({d.current})</strong> : null}{x.idle ? <span className="muted"> ({d.idle})</span> : null}</td>
              <td>{when(x.lastSeenAt, lang)}</td><td>{when(x.expiresAt, lang)}</td>
              <td>{!x.current && <ActionButton endpoint="/api/v1/rcs/sessions" method="DELETE" body={{ id: x.id }} label={d.end} labels={L()} />}</td></tr>
          ))}</tbody></table>
        {sessions.length > 1 && <ActionButton endpoint="/api/v1/rcs/sessions" method="DELETE" body={{ id: "others" }} label={d.endOthers} labels={L()} />}
      </section>

      <section className="card">
        <h2>{d.invites}</h2>
        {inv.length === 0 ? <p className="muted small">—</p> : (
          <ul className="small">{(inv as { id: string; note: string | null; expires_at: Date; used_at: Date | null; revoked_at: Date | null }[]).map((i) => (
            <li key={i.id}>{i.note ?? "—"} · {i.used_at ? d.used : i.revoked_at ? d.revoked : <>{d.unused} · {when(i.expires_at, lang)} <ActionButton endpoint={`/api/v1/rcs/invitations/${i.id}`} method="DELETE" body={{}} label={d.revoke} labels={L()} /></>}</li>
          ))}</ul>
        )}
      </section>

      <section>
        <h2>{d.checkpoint}</h2>
        <p className="small muted">{d.checkpointNote}</p>
        <CheckpointTool t={d.cp} />
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Account params={params} /></Suspense>;
}
