import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { labels, rcsLang } from "@/lib/rcs/ui";
import { ActionForm } from "@/components/rcs/action-form";
import { listSeries, seriesDetail } from "@/lib/thresholds/store";
import { listProblems } from "@/lib/rsrs/store";
import { listStudies } from "@/lib/constitution/store";

const T = {
  en: {
    title: "RDT · CDT · RSRS rounds as state transitions", back: "Threshold studies",
    intro: "Each step takes the current RSRS round input and runs the scheduler three times: as is, without the specified contributor group (RDT withdrawal, provider held fixed) and without the named provider (CDT withdrawal, contributor held fixed). RDT T∧E∧I∧D and CDT T∧D∧G∧V (+S) are read from their own withdrawals; one pass is never copied into the other. Exclusion X is never computed.",
    limits: "Constructed research use only. No finding here may be used to exclude a person or to make an employment decision; such fields are refused.",
    none: "No series yet.", create: "Open series", step: "Add step", runRound: "Also run the RSRS round on the same input", publish: "Publish latest registers to the linked studies",
    code: "Code", problem: "RSRS problem", contributors: "Contributor group (bearer codes)", provider: "Provider owner label", essential: "Essential operations (codes; blank = all)",
    floor: "Absolute floor (operations)", relative: "Relative tolerance", window: "Window (steps)", rdtStudy: "RDT study", cdtStudy: "CDT study", noneOpt: "—",
    sub: "Substitution", dep: "Capital dependence", realloc: "Reallocation", retention: "Capability retention", route: "Essential-panel access", t: "Step",
    yes: "yes", no: "no", unknown: "unknown",
  },
  ja: {
    title: "RDT・CDT・RSRSラウンドの状態遷移", back: "臨界点の調査",
    intro: "各ステップは現在のRSRSラウンド入力に対してスケジューラを3回実行します：そのまま、指定した寄与者群を外して（RDTの撤去、提供者は固定）、指名した提供者を外して（CDTの撤去、寄与者は固定）。RDT T∧E∧I∧DとCDT T∧D∧G∧V（+S）はそれぞれ自分の撤去実験から読み、一方の合格を他方へ写しません。排除Xは計算しません。",
    limits: "研究用の構成データ専用です。ここでの所見を人物の排除や雇用判断に使うことはできず、そのための項目は拒否されます。",
    none: "まだ系列がありません。", create: "系列を開く", step: "ステップを追加", runRound: "同じ入力でRSRSラウンドも実行", publish: "最新のレジスタを紐づけた調査へ公開",
    code: "コード", problem: "RSRSの課題", contributors: "寄与者群（担い手コード）", provider: "提供者の所有者ラベル", essential: "必須の作動（コード、空欄＝全て）",
    floor: "絶対的下限（作動数）", relative: "相対許容度", window: "窓（ステップ数）", rdtStudy: "RDT調査", cdtStudy: "CDT調査", noneOpt: "—",
    sub: "代替", dep: "資本依存", realloc: "再配分", retention: "能力の保持", route: "必須パネルへのアクセス", t: "ステップ",
    yes: "はい", no: "いいえ", unknown: "不明",
  },
};

async function Dynamics({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  await memberPage(lang);
  const d = T[lang];
  const [series, problems, studies] = await Promise.all([listSeries(), listProblems(), listStudies()]);
  const details = await Promise.all(series.map((s: Record<string, any>) => seriesDetail(s.id)));
  const tri: [string, string][] = [["unknown", d.unknown], ["true", d.yes], ["false", d.no]];
  return (
    <>
      <p className="small"><Link href={`/${lang}/rcs/constitution/thresholds`}>← {d.back}</Link></p>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      <p className="notice small">{d.limits}</p>
      {details.length === 0 && <p className="muted">{d.none}</p>}
      {details.map(({ series: s, steps, reading }) => (
        <section key={s.id} className="card">
          <h2>{s.code}</h2>
          <p className="small">{d.contributors}: {s.contributor_bearers.join(", ")} · {d.provider}: {s.provider_owner} · {d.window}: {s.window_steps}</p>
          <table className="small"><thead><tr><th>{d.t}</th><th>RDT T/E/I/D → </th><th>CDT T/D/G/V/S → local · window</th><th>{d.sub}</th><th>{d.dep}</th><th>{d.realloc}</th><th>{d.retention}</th></tr></thead>
            <tbody>{steps.map((x, i) => (
              <tr key={x.t}><td>{x.t}{x.round_id ? " ●" : ""}</td>
                <td>{[x.state.rdt.T, x.state.rdt.E, x.state.rdt.I, x.state.rdt.D].map((v) => v[0]).join("")} → <strong>{x.state.rdt.feasibility}</strong> · X {x.state.rdt.X}</td>
                <td>{[x.state.cdt.T, x.state.cdt.D, x.state.cdt.G, x.state.cdt.V, x.state.cdt.S].map((v) => v[0]).join("")} → <strong>{x.state.cdt.local}</strong> · {x.state.cdt.window.local}</td>
                <td>{x.state.substitution}</td><td>{x.state.base.dependence ?? "—"}</td><td>{reading.reallocation[i] ?? "—"}</td><td>{reading.capabilityRetention[i] ?? "—"}</td></tr>))}</tbody></table>
          <p className="small">{d.route}: <strong>{reading.opportunity.route}</strong> · lapses {reading.opportunity.lapses} · {d.dep}: {reading.capitalDependence.transformation} · RDT∧¬CDT: {reading.rdtWithoutCdt}</p>
          <ActionForm compact endpoint={`/api/v1/thresholds/series/${s.id}/steps`} labels={labels(t, d.step)} title={d.step} fields={[
            { name: "runRound", label: d.runRound, type: "checkbox" },
            ...(["E", "I", "basicProvisionFunded", "reserveAboveFloor", "repairRoute", "appealCompleted", "bindingAmendment", "consequentialChange", "privateReturnVeto", "upstreamDisplaced"] as const)
              .map((k) => ({ name: k, label: k, type: "select" as const, options: tri, defaultValue: "unknown" })),
            { name: "X", label: "X", type: "select", options: [["not_observed", "not observed"], ["observed", "observed"]] },
          ]} />
          {(s.rdt_study_id || s.cdt_study_id) && <ActionForm compact endpoint={`/api/v1/thresholds/series/${s.id}/publish`} labels={labels(t, d.publish)} fields={[]} />}
        </section>
      ))}
      <ActionForm endpoint="/api/v1/thresholds/series" labels={labels(t, d.create)} title={d.create} fields={[
        { name: "code", label: d.code, type: "text", required: true },
        { name: "problemId", label: d.problem, type: "select", options: problems.map((p: Record<string, any>) => [p.id, `${p.code} · ${p.title}`] as [string, string]) },
        { name: "contributorBearers", label: d.contributors, type: "text", required: true }, { name: "providerOwner", label: d.provider, type: "text", required: true },
        { name: "essentialOps", label: d.essential, type: "text" }, { name: "floor", label: d.floor, type: "number", min: 0, defaultValue: "1" },
        { name: "relative", label: d.relative, type: "number", min: 0, max: 1, step: 0.01, defaultValue: "0.95" }, { name: "window", label: d.window, type: "number", min: 1, max: 24, defaultValue: "3" },
        { name: "rdtStudyId", label: d.rdtStudy, type: "select", options: [["", d.noneOpt], ...studies.filter((x) => x.kind === "RDT").map((x) => [x.id, x.title] as [string, string])] },
        { name: "cdtStudyId", label: d.cdtStudy, type: "select", options: [["", d.noneOpt], ...studies.filter((x) => x.kind === "CDT").map((x) => [x.id, x.title] as [string, string])] },
      ]} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><Dynamics params={params} /></Suspense>;
}
