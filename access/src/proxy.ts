import { NextResponse, type NextRequest } from "next/server";

/** Sends "/" to /ja or /en based on the browser's preferred language. */
export function proxy(req: NextRequest) {
  const accept = req.headers.get("accept-language") ?? "";
  const lang = /^\s*ja\b/i.test(accept) || !/\ben\b/i.test(accept) ? "ja" : "en";
  return NextResponse.redirect(new URL(`/${lang}`, req.url));
}

export const config = { matcher: "/" };
