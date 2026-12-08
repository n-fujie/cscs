"use client";
import { useState } from "react";
import { api } from "@/lib/client-api";
import type { Lang } from "@/lib/i18n";

type Suggestion = { id: string; task: string; model: string; output: Record<string, unknown>; dropped: number; status: string; adopted_ref: string | null; created_at: string };

const T = {
  ja: {
    task: "作業", text: "資料（未公開でも可。この端末上のモデルにだけ送られます）", textB: "比較する制度B", items: "候補を探す対象（1行に1つ：成果・資料の名前）",
    run: "候補を作る", busy: "ローカルモデルで処理中…", tasks: { structure: "研究資料の構造化", evidence_candidates: "証拠候補の抽出", contribution_candidates: "研究貢献関係の候補", institution_compare: "制度比較の補助", shape_candidates: "作動形状候補（MSOIアドレス候補）の抽出", msoi_candidates: "MSOI分類候補（列挙した形状）", rsrs_allocation_candidates: "RSRS資源配分の候補（列挙した作動と担い手）", threshold_evidence_candidates: "RDT・CDTの証拠候補", rule_conflict_candidates: "制度規則の矛盾候補", falsification_candidates: "反証候補" },
    label: "AIによる推論（未検証）", note: "これは証拠ではありません。採用するときは、通常のフォームで記録を作り、その記録を参照として入力してください。",
    dropped: (n: number) => `資料に一字一句見つからない引用など ${n} 件を破棄しました。`, dismiss: "破棄", adopt: "採用済みにする", ref: "作成した記録の参照（ID等）",
    list: "これまでの提案（本人のみ閲覧）", none: "まだありません。", unavailable: "ローカルAIは設定されていません（LOCAL_AI_MODEL）。外部のAIサービスには送信しません。", failed: "モデルの応答を使えませんでした。",
    status: { unverified: "未検証", dismissed: "破棄", adopted: "採用（記録作成済み）" },
    review: (e: number, r: number, u: number, c: number) => `候補の判定：証拠候補にできる ${e} 件・人による確認が必要 ${r} 件（うち認識状態が未解決 ${u} 件、相互に矛盾 ${c} 件）。いずれも制度上の効力はありません。`,
  },
  en: {
    task: "Task", text: "Material (may be unpublished; it is sent only to the model on this machine)", textB: "Institution B to compare", items: "Items to relate (one per line: names of works or materials)",
    run: "Make suggestions", busy: "Running on the local model…", tasks: { structure: "Structure research material", evidence_candidates: "Extract evidence candidates", contribution_candidates: "Suggest contribution relations", institution_compare: "Help compare institutions", shape_candidates: "Extract operational-shape candidates (candidate MSOI addresses)", msoi_candidates: "MSOI classification candidates (listed shapes)", rsrs_allocation_candidates: "RSRS allocation candidates (listed operations and bearers)", threshold_evidence_candidates: "RDT / CDT evidence candidates", rule_conflict_candidates: "Rule-conflict candidates", falsification_candidates: "Falsification candidates" },
    label: "AI inference (unverified)", note: "This is not evidence. To use it, create the record through the ordinary form and enter that record as the reference.",
    dropped: (n: number) => `${n} item(s) discarded (quotes not found word for word in the material, and the like).`, dismiss: "Dismiss", adopt: "Mark adopted", ref: "Reference of the record you created",
    list: "Earlier suggestions (visible only to you)", none: "None yet.", unavailable: "No local AI is configured (LOCAL_AI_MODEL). Nothing is sent to outside AI services.", failed: "The model's answer could not be used.",
    status: { unverified: "Unverified", dismissed: "Dismissed", adopted: "Adopted (record created)" },
    review: (e: number, r: number, u: number, c: number) => `Candidates: ${e} may be offered as evidence candidates; ${r} need a person's review (${u} with unresolved epistemic state, ${c} contradicting each other). None has any institutional effect.`,
  },
};

export function AiAssist({ lang, available, initial }: { lang: Lang; available: boolean; initial: Suggestion[] }) {
  const t = T[lang];
  const [task, setTask] = useState<keyof typeof t.tasks>("structure");
  const [text, setText] = useState("");
  const [textB, setTextB] = useState("");
  const [items, setItems] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [list, setList] = useState<Suggestion[]>(initial);

  async function run(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const body: Record<string, unknown> = { task, text };
    if (task === "institution_compare" || (task === "rule_conflict_candidates" && textB.trim())) body.textB = textB;
    if (task === "contribution_candidates" || task === "msoi_candidates" || task === "rsrs_allocation_candidates") body.items = items.split("\n").map((s) => s.trim()).filter(Boolean);
    const r = await api<Suggestion & { createdAt: string }>("/api/v1/rcs/ai-assist", { body });
    setBusy(false);
    if (r.ok) setList([{ ...r.data, adopted_ref: null, created_at: r.data.createdAt }, ...list]);
    else setErr(r.status === 503 ? t.unavailable : t.failed);
  }
  async function decide(id: string, status: "dismissed" | "adopted") {
    const adoptedRef = status === "adopted" ? window.prompt(t.ref) : null;
    if (status === "adopted" && !adoptedRef) return;
    const r = await api(`/api/v1/rcs/ai-assist/${id}`, { method: "PATCH", body: { status, adoptedRef } });
    if (r.ok) setList(list.map((s) => (s.id === id ? { ...s, status, adopted_ref: adoptedRef } : s)));
  }

  return (
    <>
      {!available && <p className="notice warn">{t.unavailable}</p>}
      <form className="card" onSubmit={run}>
        <label className="field"><span>{t.task}</span>
          <select value={task} onChange={(e) => setTask(e.target.value as keyof typeof t.tasks)}>
            {Object.entries(t.tasks).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="field"><span>{t.text}</span><textarea required minLength={20} maxLength={20000} rows={8} value={text} onChange={(e) => setText(e.target.value)} /></label>
        {(task === "institution_compare" || task === "rule_conflict_candidates") && <label className="field"><span>{t.textB}</span><textarea required={task === "institution_compare"} minLength={20} maxLength={20000} rows={6} value={textB} onChange={(e) => setTextB(e.target.value)} /></label>}
        {(task === "contribution_candidates" || task === "msoi_candidates" || task === "rsrs_allocation_candidates") && <label className="field"><span>{t.items}</span><textarea required rows={4} value={items} onChange={(e) => setItems(e.target.value)} /></label>}
        <button className="btn" disabled={busy || !available}>{busy ? t.busy : t.run}</button>
        {err && <p className="error-text" role="alert">{err}</p>}
      </form>
      <h2>{t.list}</h2>
      {list.length === 0 && <p className="muted">{t.none}</p>}
      {list.map((s) => (
        <article key={s.id} className="card" data-ai-suggestion={s.status}>
          <p className="spread"><span className="badge">{t.label}</span><span className="small muted">{t.tasks[s.task as keyof typeof t.tasks]} · {s.model} · {t.status[s.status as keyof typeof t.status]}</span></p>
          <p className="small">{t.note}</p>
          {s.dropped > 0 && <p className="small muted">{t.dropped(s.dropped)}</p>}
          {(() => {
            const cands = Object.values(s.output ?? {}).find(Array.isArray) as { assessment?: { eligible: boolean; review: string; epistemic: string } }[] | undefined;
            const a = (cands ?? []).map((c) => c.assessment).filter((x): x is NonNullable<typeof x> => !!x);
            if (!a.length) return null;
            return <p className="small" data-ai-review>{t.review(a.filter((x) => x.eligible).length, a.filter((x) => x.review === "required").length, a.filter((x) => x.epistemic === "unresolved").length, a.filter((x) => x.epistemic === "contested").length)}</p>;
          })()}
          <pre className="small" style={{ whiteSpace: "pre-wrap", overflowX: "auto" }}>{JSON.stringify(s.output, null, 2)}</pre>
          {s.adopted_ref && <p className="small">→ {s.adopted_ref}</p>}
          {s.status === "unverified" && <div className="row"><button className="btn secondary sm" onClick={() => decide(s.id, "adopted")}>{t.adopt}</button><button className="btn secondary sm" onClick={() => decide(s.id, "dismissed")}>{t.dismiss}</button></div>}
        </article>
      ))}
    </>
  );
}
