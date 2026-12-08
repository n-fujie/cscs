import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { localAiConfig } from "@/lib/ai/local";
import { listModels, listSuggestions } from "@/lib/ai/suggestions";
import { ActionForm } from "@/components/rcs/action-form";
import { labels, when } from "@/lib/rcs/ui";
import Link from "next/link";
import { AiAssist } from "@/components/rcs/ai-assist";

async function View({ params }: { params: Promise<{ lang: string }> }) {
  const { lang, t } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const cfg = localAiConfig();
  const [rows, models] = await Promise.all([listSuggestions(me.id), listModels()]);
  const configured = "error" in cfg ? null : cfg.model;
  const current = models.find((m) => m.name === configured && !m.expired_at);
  const ja = lang === "ja";
  return (
    <>
      <h1>{ja ? "ローカルAIによる研究補助" : "Research assistance by a local AI"}</h1>
      <p className="notice small">{ja
        ? "この端末で動くモデルだけを使います（有料APIや外部サービスには送りません）。AIは不正の認定、犯罪予測、人物の採点・順位付け、信用による排除を行いません。出力はすべて未検証の推論として、検証済みの証拠とは別に保管されます。"
        : "Only a model running on this machine is used (no paid API, no outside service). The AI does not find fraud, predict crime, score or rank people, or exclude anyone on credit. Every output is kept as unverified inference, apart from verified evidence."}</p>
      <section className="card">
        <h2>{ja ? "モデル登録（IROSの ai_model 主体）" : "Model register (IROS ai_model agents)"}</h2>
        <p className="small">{ja
          ? "提案を保存できるのは、登録済みで失効していないモデルだけです。モデルを変えたら新しいモデルを登録し、IROSで ai_model の継承を記録してください（継承が完了すると前のモデルは失効します）。本アプリはモデルをダウンロードしません。"
          : "Suggestions are kept only from a registered, unexpired model. When the model changes, register the new one and record an ai_model succession in IROS (completing it expires the previous model). This application downloads no model."}</p>
        <p className="small">{ja ? "設定中のモデル" : "Configured model"}: <code>{configured ?? "—"}</code> · {configured ? (current ? `${ja ? "登録済み" : "registered"} (${current.code})` : (ja ? "未登録または失効" : "not registered or expired")) : (ja ? "未設定" : "not configured")}</p>
        {models.length > 0 && <table className="small"><thead><tr><th>{ja ? "モデル" : "Model"}</th><th>digest</th><th>IROS</th><th>{ja ? "状態" : "Status"}</th></tr></thead>
          <tbody>{models.map((m) => <tr key={m.id}><td>{m.name}</td><td>{m.digest ?? "—"}</td><td><Link href={`/${lang}/rcs/iros`}>{m.code}</Link></td><td>{m.expired_at ? `${ja ? "失効" : "expired"} ${when(m.expired_at, lang)} · ${m.expiry_reason}` : (ja ? "有効" : "active")}</td></tr>)}</tbody></table>}
        <ActionForm endpoint="/api/v1/rcs/ai-assist/models" labels={labels(t, ja ? "登録" : "Register")} title={ja ? "モデルを登録" : "Register a model"} fields={[
          { name: "name", label: ja ? "モデル名（LOCAL_AI_MODEL と同じ）" : "Model name (as in LOCAL_AI_MODEL)", type: "text", required: true, defaultValue: configured ?? "" },
          { name: "digest", label: ja ? "ダイジェスト（任意。ローカルサーバーが示す値）" : "Digest (optional, as the local server reports it)", type: "text" },
        ]} />
      </section>
      <AiAssist lang={lang} available={!("error" in cfg) && !!current} initial={JSON.parse(JSON.stringify(rows))} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/ai-assist">) {
  return <Suspense fallback={<p className="muted">…</p>}><View params={params} /></Suspense>;
}
