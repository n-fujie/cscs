import { Suspense } from "react";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { can } from "@/lib/auth/permissions";
import { listAudit, listMembers } from "@/lib/repo/members";
import { dateTime } from "@/lib/format";
import { MemberForm } from "@/components/org-forms";

async function OrgSettings({ params }: { params: PageProps<"/[lang]/org/settings">["params"] }) {
  const { lang, d } = await pageLang(params);
  const { user } = await orgUser(lang, "case:read");
  const t = d.org;
  if (!can(user.role, "members:manage")) return <><h1>{t.nav.settings}</h1><p className="notice">{t.forbidden}</p></>;
  const [members, log] = await Promise.all([listMembers(user.orgId), listAudit(user.orgId, 100)]);
  return (
    <>
      <h1>{t.nav.settings}</h1>
      <h2>{t.members}</h2>
      <table className="table"><tbody>{members.map((m) => <tr key={m.id}><td>{m.display_name}</td><td>{m.email}</td><td>{t.roles[m.role as keyof typeof t.roles]}</td></tr>)}</tbody></table>
      <MemberForm t={t} c={d.common} />
      <div className="spread"><h2>{t.auditLog}</h2><a className="btn sm secondary" href="/api/v1/org/audit?download=1">{t.exportAudit}</a></div>
      <div className="table-wrap">
        <table className="table small"><tbody>{log.map((l) => <tr key={l.id}><td>{dateTime(l.at, lang)}</td><td>{l.actor ?? "—"}</td><td>{l.action}</td><td>{l.target_type ?? ""}</td></tr>)}</tbody></table>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/org/settings">) {
  return <Suspense fallback={<p className="muted">…</p>}><OrgSettings params={params} /></Suspense>;
}
