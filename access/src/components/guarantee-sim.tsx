"use client";
import { useMemo, useState } from "react";
import type { Dict, Lang } from "@/lib/i18n";
import { simulate, SimInputError, type LossMode, type SimInput } from "@/lib/guarantee/sim";
import { yen } from "@/lib/format";

// Defaults echo the illustrative scenario in the CSCS paper (20 contracts, ¥4.2M total cap). Synthetic only.
const DEFAULTS: SimInput = {
  poolYen: 4_200_000, perCaseCapYen: 300_000, contributors: 10, cases: 20, monthlyRentYen: 80_000, monthsGuaranteed: 3,
  defaultRate: 0.1, recoveryRate: 0.3, lossMode: "reserve_first", reserveYen: 500_000, perContributorCapYen: 100_000,
};

export function GuaranteeSim({ lang, t }: { lang: Lang; t: Dict["guarantee"] }) {
  const [i, setI] = useState<SimInput>(DEFAULTS);
  const result = useMemo(() => {
    try {
      return { ok: true as const, r: simulate(i) };
    } catch (e) {
      return { ok: false as const, msg: e instanceof SimInputError ? e.message : "invalid" };
    }
  }, [i]);
  const num = (k: keyof SimInput, label: string, step = 1, scale = 1) => (
    <label className="field">
      <span>{label}</span>
      <input type="number" inputMode="decimal" min={0} step={step} value={Number(i[k]) * scale}
        onChange={(e) => setI({ ...i, [k]: e.target.value === "" ? 0 : Number(e.target.value) / scale })} />
    </label>
  );
  return (
    <>
      <div className="card">
        <div className="grid grid-2">
          {num("poolYen", t.pool, 10000)}
          {num("perCaseCapYen", t.perCase, 10000)}
          {num("contributors", t.contributors)}
          {num("cases", t.cases)}
          {num("monthlyRentYen", t.rent, 1000)}
          {num("monthsGuaranteed", t.months)}
          {num("defaultRate", `${t.defaultRate} (%)`, 1, 100)}
          {num("recoveryRate", `${t.recoveryRate} (%)`, 1, 100)}
        </div>
        <label className="field">
          <span>{t.lossSplit}</span>
          <select value={i.lossMode} onChange={(e) => setI({ ...i, lossMode: e.target.value as LossMode })}>
            {Object.entries(t.lossModes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {i.lossMode === "reserve_first" && num("reserveYen", t.reserve, 10000)}
        {i.lossMode === "capped" && num("perContributorCapYen", t.perContributorCap, 10000)}
      </div>
      <h2>{t.results} <span className="badge synthetic">synthetic</span></h2>
      {result.ok ? (
        <dl className="kv" aria-live="polite">
          <dt>{t.covered}</dt><dd>{result.r.coveredCases}</dd>
          <dt>{t.uncovered}</dt><dd>{result.r.uncoveredCases}{result.r.uncoveredCases > 0 && <span className="small muted"> — {t.capExceeded}</span>}</dd>
          <dt>{t.expectedLoss}</dt><dd>{yen(result.r.expectedLossYen, lang)}</dd>
          {i.lossMode === "reserve_first" && <><dt>{t.reserve}</dt><dd>{yen(result.r.reserveUsedYen, lang)}</dd></>}
          <dt>{t.lossPerContributor}</dt><dd>{yen(result.r.lossPerContributorYen, lang)}</dd>
          <dt>{t.unallocatedLoss}</dt><dd>{yen(result.r.unallocatedLossYen, lang)}</dd>
        </dl>
      ) : (
        <p className="error-text" role="alert">{result.msg}</p>
      )}
      <p className="notice warn small">{t.note}</p>
    </>
  );
}
