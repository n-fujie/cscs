import { connection } from "next/server";
import { modeState } from "@/lib/mode";
import { operatorDetails } from "@/lib/operator";
import type { Lang } from "@/lib/i18n";

const LABEL: Record<string, { ja: string; en: string }> = {
  local_research: { ja: "ローカル研究モード", en: "Local Research Mode" },
  synthetic_demo: { ja: "公開デモ（架空データのみ）", en: "Public Synthetic Demo (fictional data only)" },
  invite_beta: { ja: "招待制ベータ", en: "Invitation-Only Beta" },
  public_service: { ja: "公開サービス", en: "Public Service" },
  regulated_services: { ja: "規制対象サービス", en: "Regulated Services" },
};

export const modeLabel = (m: string, lang: Lang) => LABEL[m]?.[lang] ?? m;

/** Which mode this deployment runs in, read per request. Wrap in <Suspense>. */
export async function ModeBanner({ lang }: { lang: Lang }) {
  await connection();
  const s = modeState();
  const ja = lang === "ja";
  return (
    <div className="banner mode-banner" role="note" data-mode={s.effective}>
      <div>
        <strong>{modeLabel(s.effective, lang)}</strong>
        {s.effective === "synthetic_demo" && (ja
          ? "：実在の人物の研究記録・住宅審査情報を入力しないでください。保存されるデータはすべて架空として扱われ、住宅審査の受付は停止しています。"
          : ": do not enter real people's research records or housing-screening information. Everything stored is treated as fictional, and housing-screening intake is off.")}
        {s.blockers.length > 0 && (ja
          ? `（${modeLabel(s.requested, lang)}は要件未達のため無効：${s.blockers.length}件）`
          : ` (${modeLabel(s.requested, lang)} was requested but is not in effect: ${s.blockers.length} unmet requirement(s))`)}
      </div>
    </div>
  );
}

/** Operator details as configured; missing items are shown as undecided, never filled in. Wrap in <Suspense>. */
export async function OperatorSection({ lang }: { lang: Lang }) {
  await connection();
  const ja = lang === "ja";
  return (
    <section>
      <h2>{ja ? "運営者情報" : "Operator"}</h2>
      <dl className="kv">
        {operatorDetails().map((f) => (
          <div key={f.key}>
            <dt>{ja ? f.ja : f.en}</dt>
            <dd>{f.value ?? <span className="muted">{ja ? "未確定" : "Not yet decided"}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
