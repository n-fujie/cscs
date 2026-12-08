import type { Lang } from "@/lib/i18n";

const en = {
  title: "Account and beta access",
  intro: "This is an invitation-only closed beta. To act on shared records you confirm your email address and give consent. Reading, exporting, deleting your account, withdrawing consent and ending sessions always work.",
  gates: "Beta gates", gatesOn: "On: a confirmed address and current consent are needed to act on shared records.", gatesOff: "Off in this environment (development or test). The same checks apply in production.",
  can: "You can act on shared records.", cannot: "You can read, but not yet act on shared records.",
  email: "Email address", verified: "Confirmed", notVerified: "Not confirmed",
  emailHelp: "A confirmation code was placed in the outbox when you signed up. No mail provider is connected to this build: an operator passes the code to you by hand.",
  code: "Confirmation code", confirm: "Confirm address", resend: "Put a new code in the outbox",
  consent: "Consent", consentVersion: "Version", consentGiven: "Given", consentNone: "No current consent",
  scopeRecords: "Required: my records are stored and shown as their visibility allows.", scopeVerification: "Required: other members may verify, contest or answer my records.", scopeResearch: "Optional: aggregate, de-identified counts may be used to evaluate this beta.",
  give: "Give consent", withdraw: "Withdraw consent",
  sessions: "Your sessions", current: "this session", idle: "idle", lastSeen: "Last seen", ends: "Ends", end: "End", endOthers: "End all other sessions", agent: "Device",
  checkpoint: "Ledger checkpoint", checkpointNote: "Keep the ledger head somewhere outside this service. If history before it were ever rewritten, checking it would show the difference.",
  cp: { create: "Make a checkpoint", keep: "Keep this text somewhere else:", verify: "Check a checkpoint", paste: "Paste a checkpoint", consistent: "The ledger still contains this checkpoint.", inconsistent: "The ledger no longer matches this checkpoint.", busy: "…", error: "Could not complete." },
  invites: "Your invitations", revoke: "Withdraw", unused: "unused", used: "used", revoked: "withdrawn",
  err_: { token_invalid: "That code is wrong or has expired.", already_verified: "Already confirmed.", consent_version_changed: "The consent text changed; reload the page.", rate_limited: "Too many attempts; try later.", validation: "Both required items must be ticked.", not_found: "Not found." },
};
export type AccountDict = typeof en;
const ja: AccountDict = {
  title: "アカウントとベータの利用",
  intro: "招待制のクローズドベータです。共有の記録に関わる操作には、メールアドレスの確認と同意が必要です。閲覧、書き出し、アカウント削除、同意の撤回、セッションの終了はいつでもできます。",
  gates: "ベータの条件", gatesOn: "有効：共有の記録に関わる操作には、確認済みのアドレスと現行の同意が必要です。", gatesOff: "この環境（開発・テスト）では無効です。本番では同じ確認が適用されます。",
  can: "共有の記録に関わる操作ができます。", cannot: "閲覧はできますが、共有の記録に関わる操作はまだできません。",
  email: "メールアドレス", verified: "確認済み", notVerified: "未確認",
  emailHelp: "登録時に確認コードが送信待ちの箱に入りました。このビルドにはメール配信事業者が接続されていないため、運営者が手渡しでコードを伝えます。",
  code: "確認コード", confirm: "アドレスを確認する", resend: "新しいコードを送信待ちの箱に入れる",
  consent: "同意", consentVersion: "版", consentGiven: "同意日時", consentNone: "現行の同意はありません",
  scopeRecords: "必須：私の記録は保存され、公開範囲に応じて表示されます。", scopeVerification: "必須：他のメンバーは私の記録を検証し、異議を述べ、応答できます。", scopeResearch: "任意：匿名化した集計数をこのベータの評価に使えます。",
  give: "同意する", withdraw: "同意を撤回する",
  sessions: "あなたのセッション", current: "このセッション", idle: "無操作", lastSeen: "最終利用", ends: "終了予定", end: "終了", endOthers: "他のセッションをすべて終了", agent: "端末",
  checkpoint: "台帳のチェックポイント", checkpointNote: "台帳の先頭をこのサービスの外に保管してください。それ以前の履歴が書き換えられれば、照合で違いがわかります。",
  cp: { create: "チェックポイントを作る", keep: "この文字列を別の場所に保管してください：", verify: "チェックポイントを照合する", paste: "チェックポイントを貼り付け", consistent: "台帳はこのチェックポイントを今も含んでいます。", inconsistent: "台帳はこのチェックポイントと一致しません。", busy: "…", error: "完了できませんでした。" },
  invites: "あなたの招待", revoke: "取り消す", unused: "未使用", used: "使用済み", revoked: "取り消し済み",
  err_: { token_invalid: "コードが違うか期限切れです。", already_verified: "確認済みです。", consent_version_changed: "同意の文面が変わりました。再読み込みしてください。", rate_limited: "試行が多すぎます。後で試してください。", validation: "必須の2項目に印をつけてください。", not_found: "見つかりません。" },
};
export function accountDict(lang: Lang): AccountDict { return lang === "ja" ? ja : en; }
