import { ActionForm } from "@/components/rcs/action-form";
import type { FormLabels } from "@/components/rcs/action-form";
import { MS_LEVELS, FEATURES, EXPIRY_RIVALS } from "@/lib/atlas/core";
import {
  BRIDGE_KINDS, BRIDGE_STATUSES, CLOCKS, EXECUTIONS, FEATURE_REGISTER, FIVE_S, FIVE_S_KEYS, LOSS_KINDS, MS_ATLAS, SUBSTRATES, SUBSTRATE_OUTCOMES, executionLabel,
} from "@/lib/atlas/multiscale";

type Row = Record<string, any>;
const T = {
  en: {
    rel: "Relations between operational shapes (MS0–MS10)", relNote: "Each relation is its own claim with a bridge type. A social rule cannot be deduced from a microphysical state, and a contract cannot establish a physical operation. Supported or contradicted needs the coupling record, a change test, a rival explanation, the address domain and Sensitivity. MS9–MS10 is hypothetical unless independently documented.",
    chain: "Chain reading", from: "From shape", fromMs: "From MS", to: "To shape", toMs: "To MS", kind: "Bridge type", status: "Status", coupling: "How the coupling is effected", changeTest: "What happens when it is changed", rival: "Rival explanation", domain: "Address domain", losses: "Recorded losses", documented: "MS9/MS10 institutions and effects independently documented", hyp: "hypothetical", add: "Add relation",
    fiveS: "Five-S (not commensurable; never combined into one value)", dim: "Dimension", bookIV: "Book IV §5.1", bookVI: "Book VI §3", msoi: "MSOI mapping", clocks: "Clocks",
    sub: "Cross-substrate comparison", subNote: "Retention, transformation and expiry are compared only for the same feature, task, interval and disturbances. No quantum processor, neuromorphic chip or biological material is used by this build; a hardware entry is the user's report with device evidence. Biological runs need a recorded ethics approval and voluntary participation.",
    feature: "Feature", task: "Task", substrate: "Substrate", execution: "Execution", outcome: "Outcome", interval: "Time interval", disturbances: "Disturbances", evidence: "Evidence", device: "Device evidence (hardware only)", ethics: "Ethics approval reference (biological only)", prev: "Previous positive state (expiry)", rivals: "Rivals excluded (expiry)", addRun: "Add substrate run", incomparable: "Not comparable (different interval or disturbances)",
    reg: "Twenty-feature register: observation conditions", regNote: "Target, evidence and executed scope are Table 2 of Book VI. The original assigns no MS address per feature: those, and conditions marked hypothetical, are this build's working hypotheses.", target: "Observation target", scope: "Executed scope", scale: "Scale (MS)", transplant: "Transplant conditions", atlas: "MS0–MS10 atlas (Book VI Table 1)", operation: "Material operation and candidate mediation", ev: "Required evidence", defeater: "Expiry test / defeater",
  },
  ja: {
    rel: "作動形状間の関係（MS0–MS10）", relNote: "関係はそれぞれ架橋種別をもつ独立した主張です。社会的規則は微視的物理状態から演繹できず、契約は物理的作動を成立させません。支持・反証には結合の記録、変更試験、対抗説明、アドレス領域、感度が必要です。MS9–MS10 は独立に文書化されない限り仮説です。",
    chain: "連鎖の読み", from: "起点の形状", fromMs: "起点MS", to: "終点の形状", toMs: "終点MS", kind: "架橋種別", status: "状態", coupling: "結合がどう実現されているか", changeTest: "変更したとき何が起きるか", rival: "対抗説明", domain: "アドレス領域", losses: "記録された損失", documented: "MS9/MS10 の制度と効果が独立に文書化済み", hyp: "仮説", add: "関係を追加",
    fiveS: "Five-S（通約不能・単一値へ合成しない）", dim: "次元", bookIV: "第IV巻 §5.1", bookVI: "第VI巻 §3", msoi: "MSOI への対応", clocks: "時計",
    sub: "基盤横断比較", subNote: "保持・変形・失効の比較は、同じ特徴・課題・時間区間・攪乱のもとでのみ行います。本ビルドは量子プロセッサ、ニューロモルフィックチップ、生体材料を使用しません。実機の記録は装置証拠付きの利用者報告です。生物基盤には倫理承認の記録と自発的参加が必要です。",
    feature: "特徴", task: "課題", substrate: "基盤", execution: "実行形態", outcome: "結果", interval: "時間区間", disturbances: "攪乱", evidence: "証拠", device: "装置証拠（実機のみ）", ethics: "倫理承認番号（生物のみ）", prev: "以前の陽性状態（失効）", rivals: "除外した対抗説明（失効）", addRun: "基盤実行を追加", incomparable: "比較不能（区間または攪乱が異なる）",
    reg: "20特徴登録簿：観測条件", regNote: "観測対象・証拠・実行範囲は第VI巻表2。原本は特徴ごとのMSアドレスを定めていないため、それと「仮説」と表示された条件は本ビルドの作業仮説です。", target: "観測対象", scope: "実行範囲", scale: "スケール（MS）", transplant: "移植条件", atlas: "MS0–MS10 アトラス（第VI巻表1）", operation: "物質的作動と候補となる媒介", ev: "必要な証拠", defeater: "失効試験・反駁条件",
  },
};
const o = (xs: readonly string[]) => xs.map((x) => [x, x.replace(/_/g, " ")] as [string, string]);

export function MultiscaleSections({ lang, id, L, relations, chain, runs, substrates }: { lang: string; id: string; L: (s?: string) => FormLabels; relations: Row[]; chain: string; runs: Row[]; substrates: Row[] }) {
  const d = lang === "ja" ? T.ja : T.en;
  const ms = o(MS_LEVELS);
  const tag = (src: string) => (src === "hypothetical" ? <span className="muted"> ({d.hyp})</span> : null);
  return (
    <>
      <section className="card">
        <h2>{d.rel}</h2>
        <p className="small muted">{d.relNote}</p>
        <p className="small">{d.chain}: <strong>{chain.replace(/_/g, " ")}</strong></p>
        {relations.length > 0 && (
          <table className="small">
            <thead><tr><th>{d.from}</th><th>{d.fromMs}</th><th>{d.kind}</th><th>{d.to}</th><th>{d.toMs}</th><th>{d.status}</th><th>Five-S</th><th>{d.losses}</th></tr></thead>
            <tbody>{relations.map((r) => (
              <tr key={r.id}><td>{r.from_shape}</td><td>{(r.from_ms as string[]).join(", ")}</td><td>{String(r.kind).replace(/_/g, " ")}</td><td>{r.to_shape}</td><td>{(r.to_ms as string[]).join(", ")}</td>
                <td>{String(r.status).replace(/_/g, " ")}{r.hypothetical ? <span className="muted"> ({d.hyp})</span> : null}</td>
                <td>{Object.entries(r.five_s ?? {}).map(([k, v]) => <div key={k}><span className="muted">{k}:</span> {String(v)}</div>)}</td>
                <td>{(r.losses as string[]).join(", ") || "—"}</td></tr>
            ))}</tbody>
          </table>
        )}
        <ActionForm endpoint={`/api/v1/atlas/investigations/${id}/relations`} labels={L(d.add)} title={d.add} fields={[
          { name: "fromShape", label: d.from, type: "text", required: true }, { name: "fromMs", label: d.fromMs, type: "multi", options: ms },
          { name: "kind", label: d.kind, type: "select", options: o(BRIDGE_KINDS) },
          { name: "toShape", label: d.to, type: "text", required: true }, { name: "toMs", label: d.toMs, type: "multi", options: ms },
          { name: "status", label: d.status, type: "select", options: o(BRIDGE_STATUSES), defaultValue: "unresolved" },
          { name: "coupling", label: d.coupling, type: "textarea" }, { name: "changeTest", label: d.changeTest, type: "textarea" }, { name: "rival", label: d.rival, type: "text" },
          { name: "addressDomain", label: d.domain, type: "text" },
          ...FIVE_S_KEYS.map((k) => ({ name: `s_${k}`, label: `${k} — ${FIVE_S[k].bookIV}`, type: "text" as const })),
          ...CLOCKS.map((k) => ({ name: `clock_${k}`, label: `${d.clocks}: ${k}`, type: "text" as const })),
          { name: "losses", label: d.losses, type: "multi", options: o(LOSS_KINDS) },
          { name: "documented", label: d.documented, type: "checkbox" },
        ]} />
        <details className="small"><summary>{d.fiveS}</summary>
          <table><thead><tr><th>{d.dim}</th><th>{d.bookIV}</th><th>{d.bookVI}</th><th>{d.msoi}</th></tr></thead>
            <tbody>{FIVE_S_KEYS.map((k) => <tr key={k}><th>{k}</th><td>{FIVE_S[k].bookIV}</td><td>{FIVE_S[k].bookVI}</td><td>{FIVE_S[k].msoi}</td></tr>)}</tbody></table>
        </details>
        <details className="small"><summary>{d.atlas}</summary>
          <table><thead><tr><th>MS</th><th>{d.operation}</th><th>{d.ev}</th><th>{d.defeater}</th></tr></thead>
            <tbody>{MS_LEVELS.map((m) => <tr key={m}><th>{m} {MS_ATLAS[m].name}</th><td>{MS_ATLAS[m].operation}</td><td>{MS_ATLAS[m].evidence}</td><td>{MS_ATLAS[m].defeater}</td></tr>)}</tbody></table>
        </details>
      </section>

      <section className="card">
        <h2>{d.sub}</h2>
        <p className="small muted">{d.subNote}</p>
        {substrates.map((g) => (
          <div key={`${g.feature}-${g.task}`}>
            <h3 className="small">{g.feature} · {g.task} <span className="muted">({g.interval}; {g.disturbances})</span></h3>
            <table className="small"><thead><tr><th>{d.substrate}</th><th>{d.outcome}</th><th>{d.execution}</th></tr></thead>
              <tbody>{SUBSTRATES.map((s) => <tr key={s}><th>{s}</th><td>{g.bySubstrate[s].outcomes.join(", ")}</td><td>{g.bySubstrate[s].executions.join("; ")}</td></tr>)}</tbody></table>
            {g.incomparable.length > 0 && <p className="small muted">{d.incomparable}: {g.incomparable.map((x: Row) => x.substrate).join(", ")}</p>}
            <ul className="small muted">{(g.notes as string[]).map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
        ))}
        {runs.length > 0 && <p className="small muted">{runs.map((r) => `${r.feature}/${r.substrate}: ${executionLabel({ substrate: r.substrate, execution: r.execution })}`).join(" · ")}</p>}
        <ActionForm endpoint={`/api/v1/atlas/investigations/${id}/substrates`} labels={L(d.addRun)} title={d.addRun} fields={[
          { name: "feature", label: d.feature, type: "select", options: o(FEATURES) }, { name: "task", label: d.task, type: "text", required: true },
          { name: "substrate", label: d.substrate, type: "select", options: o(SUBSTRATES) }, { name: "execution", label: d.execution, type: "select", options: o(EXECUTIONS), defaultValue: "not_executed" },
          { name: "outcome", label: d.outcome, type: "select", options: o(SUBSTRATE_OUTCOMES), defaultValue: "unresolved" },
          { name: "interval", label: d.interval, type: "text", required: true }, { name: "disturbances", label: d.disturbances, type: "text", required: true },
          { name: "evidence", label: d.evidence, type: "textarea" }, { name: "deviceEvidence", label: d.device, type: "text" }, { name: "ethicsReference", label: d.ethics, type: "text" },
          { name: "previousPositive", label: d.prev, type: "text" }, { name: "rivalsExcluded", label: d.rivals, type: "multi", options: o(EXPIRY_RIVALS) },
        ]} />
      </section>

      <section className="card">
        <h2>{d.reg}</h2>
        <p className="small muted">{d.regNote}</p>
        <table className="small"><thead><tr><th></th><th>{d.target}</th><th>{d.evidence}</th><th>{d.scope}</th><th>{d.scale}</th><th>{d.interval}</th><th>{d.transplant}</th></tr></thead>
          <tbody>{FEATURE_REGISTER.map((f) => (
            <tr key={f.feature}><th>{f.feature}</th><td>{f.target}</td><td>{f.evidence}</td><td>{f.scope}</td>
              <td>{f.scale.ms.join(", ")}{tag(f.scale.source)}</td><td>{f.interval.text}{tag(f.interval.source)}</td><td>{f.transplant.text}{tag(f.transplant.source)}</td></tr>
          ))}</tbody></table>
      </section>
    </>
  );
}
