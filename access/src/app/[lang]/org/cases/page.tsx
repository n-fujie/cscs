import { Suspense } from "react";
import Link from "next/link";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { can } from "@/lib/auth/permissions";
import { listCases } from "@/lib/repo/cases";
import { NewCaseForm } from "@/components/org-forms";

async function Cases({ params }: { params: PageProps<"/[lang]/org/cases">["params"] }) {
  const { lang, d } = await pageLang(params);
  const { user } = await orgUser(lang, "case:read");
  const cases = await listCases(user.orgId);
  const t = d.org;
  return (
    <>
      <h1>{t.nav.cases}</h1>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{t.refCode}</th><th>{t.labels.status}</th><th>{d.cases.fields.reasonStatus}</th><th>{d.cases.fields.correction}</th><th>{d.cases.fields.movedInOn}</th><th></th></tr></thead>
          <tbody>
            {cases.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/${lang}/org/cases/${c.id}`}>{c.ref_code}</Link></td>
                <td>{t.status[c.status]}</td>
                <td>{d.cases.reasonStatus[c.reason_status as keyof typeof d.cases.reasonStatus]}</td>
                <td>{d.cases.correction[c.correction_status as keyof typeof d.cases.correction]}{c.correction_status === "corrected" && !c.moved_in_on && <span className="badge soft" style={{ marginLeft: 6 }}>!</span>}</td>
                <td>{c.moved_in_on ?? "—"}</td>
                <td>{c.data_kind === "synthetic" && <span className="badge synthetic">{d.common.syntheticBadge}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {can(user.role, "case:write") && (
        <>
          <h2>{t.newCase}</h2>
          <NewCaseForm t={t} c={d.common} cases={d.cases} />
        </>
      )}
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/org/cases">) {
  return <Suspense fallback={<p className="muted">…</p>}><Cases params={params} /></Suspense>;
}
