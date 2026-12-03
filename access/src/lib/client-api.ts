export type ApiResult<T> = { ok: true; data: T; status: number } | { ok: false; status: number; error: string; data?: Record<string, unknown> };

/** JSON fetch for same-origin API calls. Never throws: network failures come back as status 0. */
export async function api<T = Record<string, unknown>>(path: string, init?: { method?: string; body?: unknown }): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: init?.method ?? (init?.body ? "POST" : "GET"),
      headers: init?.body ? { "content-type": "application/json" } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: data as T, status: res.status };
    return { ok: false, status: res.status, error: (data as { error?: string }).error ?? "error", data };
  } catch {
    return { ok: false, status: 0, error: "network" };
  }
}

export function errorText(r: { status: number; error: string }, c: { errorNetwork: string; errorValidation: string; errorDuplicate: string; errorGeneric: string }): string {
  if (r.status === 0) return c.errorNetwork;
  if (r.status === 400) return c.errorValidation;
  if (r.status === 409 && r.error === "duplicate") return c.errorDuplicate;
  return c.errorGeneric;
}
