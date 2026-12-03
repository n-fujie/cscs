import { Suspense } from "react";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { can } from "@/lib/auth/permissions";
import { listAllocations, listGuarantors } from "@/lib/repo/guarantees";
import { listCases } from "@/lib/repo/cases";
import { yen } from "@/lib/format";
import { AllocateForm, AllocationActions, GuarantorForm } from "@/components/org-forms";

async function Guarantees({ params }: { params: PageProps<"/[lang]/org/guarantees">["params"] }) {
  const { lang, d } = await pageLang(params);
  const { user } = await orgUser(lang, "guarantee:read");
  const [guarantors, allocations, cases] = await Promise.all([listGuarantors(user.orgId), listAllocations(user.orgId), listCases(user.orgId)]);
  const t = d.org;
  const write = can(user.role, "guarantee:write");
  return (
    <>
      <h1>{t.nav.guarantees} <span className="badge synthetic">{d.common.syntheticBadge}</span></h1>
      <p className="notice warn">{t.simulationOnly}</p>
      <h2>{t.guarantors}</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{t.labels.name}</th><th>{t.capTotal}</th><th>{t.capPerCase}</th><th>{t.used}</th><th>{t.remaining}</th><th>{t.termMonths}</th></tr></thead>
          <tbody>
            {guarantors.map((g) => {
              const used = Number(g.active_yen);
              const total = Number(g.cap_total_yen);
              return (
                <tr key={g.id}>
                  <td>{g.name}</td><td>{yen(total, lang)}</td><td>{yen(g.cap_per_case_yen, lang)}</td>
                  <td>{yen(used, lang)}<div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${Math.min(100, (used / total) * 100)}%` }} /></div></td>
                  <td>{yen(total - used, lang)}</td><td>{g.term_months}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {write && <><h3>{t.addGuarantor}</h3><GuarantorForm t={t} c={d.common} /></>}
      {write && guarantors.length > 0 && (
        <><h2>{t.allocate}</h2><AllocateForm t={t} c={d.common} guarantors={guarantors.map((g) => ({ id: g.id, name: g.name }))} cases={cases.map((c) => ({ id: c.id, ref_code: c.ref_code }))} /></>
      )}
      <h2>{t.allocate}</h2>
      <ul className="list-plain">
        {allocations.map((a) => (
          <li key={a.id} className="spread">
            <span>{a.ref_code} · {a.guarantor_name} · {yen(a.amount_yen, lang)} · {a.term_end} · <span className="badge soft">{t.allocStatus[a.status as keyof typeof t.allocStatus]}</span>
              {a.claim_yen && <span className="small"> · {t.claimAmount} {yen(a.claim_yen, lang)}</span>}</span>
            {write && a.status === "active" && <AllocationActions t={t} c={d.common} id={a.id} amount={Number(a.amount_yen)} />}
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/org/guarantees">) {
  return <Suspense fallback={<p className="muted">…</p>}><Guarantees params={params} /></Suspense>;
}
