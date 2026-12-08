import { NextRequest } from "next/server";
import { q, q1 } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";

export const ORIGIN = "http://localhost:3020";
export const PASSWORD = "integration-test-password";

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

/** Calls a route handler the way Next.js would. */
export async function call(handler: unknown, opts: { method?: string; body?: unknown; cookie?: string; params?: Record<string, string>; origin?: string | null; path?: string; rawBody?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { host: "localhost:3020", ...opts.headers };
  if (opts.origin !== null) headers.origin = opts.origin ?? ORIGIN;
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.body !== undefined || opts.rawBody !== undefined) headers["content-type"] = "application/json";
  const req = new NextRequest(`${ORIGIN}${opts.path ?? "/api/test"}`, {
    method: opts.method ?? (opts.body !== undefined || opts.rawBody !== undefined ? "POST" : "GET"),
    headers,
    body: opts.rawBody ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  const res = await (handler as Handler)(req, { params: Promise.resolve(opts.params ?? {}) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json: json as Record<string, any>, res };
}

export async function makeOrg(name: string) {
  const o = await q1<{ id: string }>(`insert into organizations (name, kind, data_kind) values ($1,'housing_support','synthetic') returning id`, [name]);
  return o!.id;
}

export async function makeUser(email: string, role: string, orgId: string | null) {
  const u = await q1<{ id: string }>(
    `insert into users (email, password_hash, display_name, role, org_id) values ($1,$2,$3,$4,$5) returning id`,
    [email, await hashPassword(PASSWORD), email.split("@")[0], role, orgId],
  );
  return u!.id;
}

export async function loginCookie(loginHandler: unknown, email: string): Promise<string> {
  const r = await call(loginHandler, { body: { email, password: PASSWORD } });
  if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status}`);
  const set = r.res.headers.get("set-cookie") ?? "";
  return set.split(";")[0];
}

export { q, q1 };
