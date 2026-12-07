"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict, Lang } from "@/lib/i18n";
import { api, errorText } from "@/lib/client-api";

export function LoginForm({ lang, t, common }: { lang: Lang; t: Dict["login"]; common: Dict["common"] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await api<{ user: { role: string } }>("/api/v1/auth/login", { body: { email, password } });
    setBusy(false);
    if (r.ok) {
      const role = r.data.user.role;
      router.push(role === "rcs_member" ? `/${lang}/rcs` : role === "researcher" || role === "platform_admin" ? `/${lang}/research` : `/${lang}/org`);
      router.refresh();
    } else if (r.status === 401) setErr(t.invalid);
    else if (r.status === 423) setErr(t.locked);
    else setErr(errorText(r, common));
  }

  return (
    <form className="card" onSubmit={submit}>
      <label className="field"><span>{t.email}</span><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="field"><span>{t.password}</span><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button className="btn" disabled={busy}>{busy ? common.loading : t.submit}</button>
      {err && <p className="error-text" role="alert">{err}</p>}
    </form>
  );
}
