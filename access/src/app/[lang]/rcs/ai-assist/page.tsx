import { Suspense } from "react";
import { memberPage } from "@/lib/rcs/auth";
import { rcsLang } from "@/lib/rcs/ui";
import { localAiConfig } from "@/lib/ai/local";
import { listSuggestions } from "@/lib/ai/suggestions";
import { AiAssist } from "@/components/rcs/ai-assist";

async function View({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await rcsLang(params);
  const { me } = await memberPage(lang);
  const cfg = localAiConfig();
  const rows = await listSuggestions(me.id);
  const ja = lang === "ja";
  return (
    <>
      <h1>{ja ? "ローカルAIによる研究補助" : "Research assistance by a local AI"}</h1>
      <p className="notice small">{ja
        ? "この端末で動くモデルだけを使います（有料APIや外部サービスには送りません）。AIは不正の認定、犯罪予測、人物の採点・順位付け、信用による排除を行いません。出力はすべて未検証の推論として、検証済みの証拠とは別に保管されます。"
        : "Only a model running on this machine is used (no paid API, no outside service). The AI does not find fraud, predict crime, score or rank people, or exclude anyone on credit. Every output is kept as unverified inference, apart from verified evidence."}</p>
      <AiAssist lang={lang} available={!("error" in cfg)} initial={JSON.parse(JSON.stringify(rows))} />
    </>
  );
}

export default function Page({ params }: PageProps<"/[lang]/rcs/ai-assist">) {
  return <Suspense fallback={<p className="muted">…</p>}><View params={params} /></Suspense>;
}
