"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import { api } from "@/lib/client-api";

const T = {
  ja: {
    request: "登録したメールアドレスを入力してください。アカウントがある場合、再設定用のリンクを送ります。",
    email: "メールアドレス", send: "再設定リンクを送る",
    sent: "受け付けました。アカウントがある場合、1時間有効のリンクがメールで届きます（届くかどうかで登録の有無はわかりません）。",
    newPw: "新しいパスワード（12文字以上）", confirm: "確認のためもう一度", set: "パスワードを設定",
    mismatch: "2つのパスワードが一致しません。", invalid: "リンクが無効か期限切れです。もう一度依頼してください。",
    done: "パスワードを設定しました。すべての端末のセッションは終了しています。ログインしてください。",
    login: "ログイン画面へ", busy: "送信中…", limited: "回数の上限に達しました。しばらくしてからお試しください。", error: "送信できませんでした。通信を確認してください。",
  },
  en: {
    request: "Enter the address you registered. If it has an account, a reset link will be sent.",
    email: "Email address", send: "Send reset link",
    sent: "Received. If the address has an account, a link valid for 1 hour is on its way (whether it arrives does not reveal whether an account exists).",
    newPw: "New password (12+ characters)", confirm: "Repeat it", set: "Set password",
    mismatch: "The two passwords differ.", invalid: "This link is invalid or has expired. Please ask again.",
    done: "Password set. Sessions on every device have ended. Please sign in.",
    login: "Go to sign in", busy: "Sending…", limited: "Too many attempts. Please try again later.", error: "Could not send. Check your connection.",
  },
};

/**
 * Password reset and invitation acceptance. The token travels in the URL fragment (#t=…), which the
 * browser never sends to the server or in a Referer header; the page removes it from the address bar.
 */
export function PasswordTokenForm({ lang, mode }: { lang: Lang; mode: "reset" | "accept" }) {
  const t = T[lang];
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "done">("idle");
  const [err, setErr] = useState("");

  useEffect(() => {
    const read = () => {
      const m = window.location.hash.match(/^#t=([A-Za-z0-9_-]{20,100})$/);
      if (m) {
        setToken(m[1]);
        setState("idle");
        history.replaceState(null, "", window.location.pathname);
      }
    };
    read();
    // The link may be opened while this page is already showing (only the fragment changes).
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (state === "done") return <div className="card"><p role="status">{t.done}</p><Link className="btn" href={`/${lang}/login`}>{t.login}</Link></div>;

  if (!token) {
    if (mode === "accept") return <p className="notice warn">{t.invalid}</p>;
    if (state === "sent") return <p className="notice" role="status">{t.sent}</p>;
    return (
      <form className="card" onSubmit={async (e) => {
        e.preventDefault(); setState("busy"); setErr("");
        const r = await api("/api/v1/auth/password-reset", { body: { email } });
        if (r.ok) setState("sent"); else { setState("idle"); setErr(r.status === 429 ? t.limited : t.error); }
      }}>
        <p>{t.request}</p>
        <label className="field"><span>{t.email}</span><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <button className="btn" disabled={state === "busy"}>{state === "busy" ? t.busy : t.send}</button>
        {err && <p className="error-text" role="alert">{err}</p>}
      </form>
    );
  }

  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault(); setErr("");
      if (pw !== pw2) { setErr(t.mismatch); return; }
      setState("busy");
      const r = await api("/api/v1/auth/password-reset/confirm", { body: { token, password: pw } });
      if (r.ok) { setState("done"); setPw(""); setPw2(""); }
      else { setState("idle"); setErr(r.status === 422 ? t.invalid : r.status === 429 ? t.limited : t.error); }
    }}>
      <label className="field"><span>{t.newPw}</span><input type="password" autoComplete="new-password" minLength={12} maxLength={200} required value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      <label className="field"><span>{t.confirm}</span><input type="password" autoComplete="new-password" minLength={12} maxLength={200} required value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
      <button className="btn" disabled={state === "busy"}>{state === "busy" ? t.busy : t.set}</button>
      {err && <p className="error-text" role="alert">{err}</p>}
    </form>
  );
}
