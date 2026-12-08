import Link from "next/link";
import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { EXPERIMENTS, REPRO_CLASSES, reproductionSummary } from "@/lib/reproduction/registry";

const T = {
  en: {
    title: "Numerical reproduction of the monograph", intro: "Every numerical experiment, with how far this build reproduces it. Classes are never upgraded because numbers agree; anything chosen here that the text does not fix makes a row an independent reimplementation. Missing code or papers are named.",
    run: "Run the Python side and the bridge test locally:", cls: { exact_reproduction: "Exact reproduction", numerical_within_tolerance: "Numerical within tolerance", independent_reimplementation: "Independent reimplementation", conceptual_replication: "Conceptual replication", not_reproducible: "Not reproducible" },
    book: "Book", id: "ID", exp: "Experiment", code: "Code", app: "In app", evidence: "Checked by", diff: "Differences kept", missing: "Missing", quantum: "No quantum processor was used anywhere: quantum entries are classical density-matrix simulations.",
  },
  ja: {
    title: "論文の数値再現", intro: "すべての数値実験と、本ビルドがどこまで再現するかの一覧です。数値が一致しても区分は引き上げません。原文で固定されていない要素を本ビルドで選んだ行は独立再実装です。欠けているコードや論文は明記しています。",
    run: "Python側とブリッジ試験をローカルで実行：", cls: { exact_reproduction: "完全再現", numerical_within_tolerance: "許容誤差内の数値一致", independent_reimplementation: "独立再実装", conceptual_replication: "概念的追試", not_reproducible: "再現不能" },
    book: "巻", id: "ID", exp: "実験", code: "コード", app: "アプリ内", evidence: "検証", diff: "保持した差異", missing: "不足", quantum: "量子プロセッサはどこでも使用していません。量子に関する行は古典的な密度行列シミュレーションです。",
  },
};

async function View({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await rcsLang(params);
  await memberPage(lang);
  const d = lang === "ja" ? T.ja : T.en;
  const s = reproductionSummary();
  return (
    <>
      <h1>{d.title}</h1>
      <p>{d.intro}</p>
      <p className="small"><strong>{d.quantum}</strong></p>
      <section className="card">
        <table className="small"><tbody>{REPRO_CLASSES.map((c) => <tr key={c}><th>{d.cls[c]}</th><td>{s.byClass[c]}</td></tr>)}<tr><th>Σ</th><td>{s.total}</td></tr></tbody></table>
        <p className="small">{d.run} <code>python3 -I research/reproduce.py --out research/out</code> · <code>npx vitest run tests/reproduction</code></p>
      </section>
      <section className="card">
        <table className="small">
          <thead><tr><th>{d.book}</th><th>{d.id}</th><th>{d.exp}</th><th></th><th>{d.code}</th><th>{d.evidence}</th><th>{d.diff} / {d.missing}</th></tr></thead>
          <tbody>{EXPERIMENTS.map((e) => (
            <tr key={e.id}><td>{e.book} {e.section}</td><td>{e.id}</td><td>{e.title}</td><td><strong>{d.cls[e.cls]}</strong></td>
              <td>{e.code}{e.app ? <> · <Link href={`/${lang}${e.app}`}>{d.app}</Link></> : null}</td>
              <td>{e.evidence}</td><td>{e.differences ?? ""}{e.missing ? <div className="muted">{d.missing}: {e.missing}</div> : null}</td></tr>
          ))}</tbody>
        </table>
      </section>
    </>
  );
}

export default function Page({ params }: { params: Promise<{ lang: string }> }) {
  return <Suspense fallback={<p className="muted">…</p>}><View params={params} /></Suspense>;
}
