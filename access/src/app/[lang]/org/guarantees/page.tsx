import { Suspense } from "react";
import { pageLang } from "@/lib/page";
import { orgUser } from "@/lib/org-page";
import { can } from "@/lib/auth/permissions";
import { listAllocations, listGuarantors } from "@/lib/repo/guarantees";
import { listCases } from "@/lib/repo/cases";
import { yen } from "@/lib/format";
import { AllocateForm, AllocationActions, GuarantorForm } from "@/components/org-forms";
import { ActionForm } from "@/components/rcs/action-form";
import { ledger } from "@/lib/recourse/store";
import { rcDict, rcLabels } from "@/lib/recourse/i18n";

async function Guarantees({ params }: { params: PageProps<"/[lang]/org/guarantees">["params"] }) {
  const { lang, d } = await pageLang(params);
  const { user } = await orgUser(lang, "guarantee:read");
  const [guarantors, allocations, cases] = await Promise.all([listGuarantors(user.orgId), listAllocations(user.orgId), listCases(user.orgId)]);
  const t = d.org;
  const write = can(user.role, "guarantee:write");
  const rc = rcDict(lang);
  const ledgers = await Promise.all(guarantors.map((g) => ledger(user.orgId, g.id)));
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
      <h2>{rc.ledger}</h2>
      <p className="small">{rc.ledgerIntro}</p>
      {guarantors.map((g, i) => {
        const L = ledgers[i];
        return (
          <section key={g.id} className="card" style={{ marginBottom: 12 }}>
            <h3>{g.name} {L.exitedAt && <span className="badge">{rc.exited}</span>}</h3>
            {!L.funded && <p className="small muted">{rc.notFunded}</p>}
            <dl className="kv small">
              <dt>{rc.opening}</dt><dd>{yen(L.opening, lang)}</dd><dt>{rc.topUps}</dt><dd>{yen(L.topUps, lang)}</dd>
              <dt>{rc.paidClaims}</dt><dd>{yen(L.paidClaims, lang)}</dd><dt>{rc.runOff}</dt><dd>{yen(L.runOffClaims, lang)}</dd>
              <dt>{rc.liquid}</dt><dd>{yen(L.liquid, lang)}</dd><dt>{rc.outstanding}</dt><dd>{yen(L.outstanding, lang)}</dd>
              <dt>{rc.headroom}</dt><dd><strong>{yen(L.headroom, lang)}</strong></dd><dt>{rc.committedGross}</dt><dd>{yen(L.committedGross, lang)}</dd>
              <dt>{rc.released}</dt><dd>{yen(L.released, lang)}</dd>
              <dt>{rc.denials}</dt><dd>{L.denials.headroom} {rc.den_.headroom} · {L.denials.sponsor_exit} {rc.den_.sponsor_exit}</dd>
              {L.exitedAt && <><dt>{rc.exited}</dt><dd>{L.exitedAt.slice(0, 10)} · {L.exitReason}</dd></>}
            </dl>
            {write && !L.exitedAt && <>
              <ActionForm endpoint={`/api/v1/org/guarantors/${g.id}/funding`} labels={rcLabels(lang, rc, rc.fund)} compact fields={[
                { name: "kind", label: rc.kind, type: "select", options: Object.entries(rc.fundKind_) as [string, string][] },
                { name: "amountYen", label: rc.amount, type: "number", min: 1, required: true },
              ]} />
              <ActionForm endpoint={`/api/v1/org/guarantors/${g.id}/exit`} labels={rcLabels(lang, rc, rc.exit)} compact danger fields={[{ name: "reason", label: rc.reason, type: "text", required: true }]} />
            </>}
          </section>
        );
      })}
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
