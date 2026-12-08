import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * Closed-beta security headers (Phase 9). Everything the app loads comes from its own origin, so the
 * Content-Security-Policy allows only 'self'. Next.js emits inline bootstrap scripts, so script-src keeps
 * 'unsafe-inline' (nonce-based CSP would make every page dynamic); development also needs 'unsafe-eval'
 * for hot reload. Framing is refused everywhere.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    // Phase 10 §8: simulator answers say, on every response, that they are not assessments of people.
    const SIM = [{ key: "X-CSCS-Use-Restriction", value: "research-simulation; not-for-credit-tenancy-guarantee-or-employment-decisions" }];
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      { source: "/api/v1/rcs/simulations/:path*", headers: SIM },
      { source: "/api/v1/rcs/simulations", headers: SIM },
      { source: "/api/v1/integration/:path*", headers: SIM },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
