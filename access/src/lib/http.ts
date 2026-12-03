import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ZodError, type ZodType } from "zod";
import { userForToken, SESSION_COOKIE, type SessionUser } from "@/lib/auth/session";
import { can, isOrgRole, type Action } from "@/lib/auth/permissions";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message?: string, public extra?: Record<string, unknown>) {
    super(message ?? code);
  }
}

export function json(data: unknown, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

/** Rejects cross-site mutations: the Origin (or Referer) must match the request host. */
export function assertSameOrigin(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin") ?? req.headers.get("referer");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) throw new ApiError(403, "origin_required");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, "bad_origin");
  }
  if (originHost !== host) throw new ApiError(403, "cross_origin");
}

export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "invalid_json");
  }
  return schema.parse(raw);
}

export async function requireUser(req: NextRequest): Promise<SessionUser> {
  const user = await userForToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) throw new ApiError(401, "unauthenticated");
  return user;
}

/** An org member allowed to perform `action`. Returns the user with a non-null orgId. */
export async function requireOrg(req: NextRequest, action: Action): Promise<SessionUser & { orgId: string }> {
  const user = await requireUser(req);
  if (!isOrgRole(user.role) || !user.orgId) throw new ApiError(403, "org_only");
  if (!can(user.role, action)) throw new ApiError(403, "forbidden");
  return user as SessionUser & { orgId: string };
}

export async function requirePlatform(req: NextRequest, action: Action): Promise<SessionUser> {
  const user = await requireUser(req);
  if (!can(user.role, action)) throw new ApiError(403, "forbidden");
  return user;
}

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response>;

/** Wraps a route handler: same-origin check, consistent JSON errors, no stack traces leaked. */
export function route<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      assertSameOrigin(req);
      return await handler(req, ctx);
    } catch (e) {
      // Let Next.js handle its own control-flow errors (dynamic bail-out, redirect, notFound).
      unstable_rethrow(e);
      if (e instanceof ApiError) return json({ error: e.code, message: e.message, ...e.extra }, e.status);
      if (e instanceof ZodError) {
        return json({ error: "validation", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, 400);
      }
      const pgCode = (e as { code?: string }).code;
      if (pgCode === "23505") return json({ error: "duplicate" }, 409);
      if (pgCode === "23514" || pgCode === "22P02" || pgCode === "23503") return json({ error: "constraint", constraint: (e as { constraint?: string }).constraint ?? null }, 422);
      console.error("[api] unhandled", e);
      return json({ error: "internal" }, 500);
    }
  };
}
