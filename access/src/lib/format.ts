export function t(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

export function yen(n: number | string, lang: "ja" | "en"): string {
  const v = typeof n === "string" ? Number(n) : n;
  return lang === "ja" ? `${v.toLocaleString("ja-JP")}円` : `¥${v.toLocaleString("en-US")}`;
}

export function pct(part: number, whole: number): string {
  if (!whole) return "–";
  return `${Math.round((part / whole) * 100)}%`;
}

export function dateTime(iso: string | Date, lang: "ja" | "en"): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleString(lang === "ja" ? "ja-JP" : "en-GB", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short" });
}

/** A random, non-identifying token for duplicate prevention. */
export function randomToken(): string {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
