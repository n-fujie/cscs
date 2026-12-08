/**
 * Operator-side signature check of an RFC 3161 token with local OpenSSL (`openssl ts -verify`).
 * Not used by the web application. No network access: the operator supplies the CA certificate (and,
 * if the token does not embed it, the authority's certificate). Used by scripts/verify-timestamp.mts.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseTimestampToken } from "./timestamp";

export function opensslBin(): string {
  if (process.env.RCS_OPENSSL) return process.env.RCS_OPENSSL;
  for (const p of ["/opt/homebrew/opt/openssl@3/bin/openssl", "/usr/local/opt/openssl@3/bin/openssl"]) if (existsSync(p)) return p;
  return "openssl";
}

export type SignatureResult = { ok: boolean; caSha256: string; output: string; tool: string };

/** Verifies the token's signature and that it covers `sha256Hex`. A response (TSR) or a bare token is accepted. */
export function verifyTokenSignature(tokenBase64: string, sha256Hex: string, caPemPath: string, untrustedPemPath?: string): SignatureResult {
  const dir = mkdtempSync(join(tmpdir(), "rcs-ts-"));
  try {
    const der = Buffer.from(tokenBase64.replace(/-----[^-]+-----|\s+/g, ""), "base64");
    const file = join(dir, "token.der");
    writeFileSync(file, der);
    // A TimeStampResp's first element is the status SEQUENCE; a bare token's is the signedData OID.
    const firstChild = der[2 + (der[1] & 0x80 ? der[1] & 0x7f : 0)];
    const isTsr = firstChild === 0x30;
    const args = ["ts", "-verify", "-digest", sha256Hex, "-sha256", ...(isTsr ? ["-in", file] : ["-token_in", "-in", file]), "-CAfile", caPemPath];
    if (untrustedPemPath) args.push("-untrusted", untrustedPemPath);
    const caSha256 = createHash("sha256").update(readFileSync(caPemPath)).digest("hex");
    try {
      const output = execFileSync(opensslBin(), args, { stdio: ["ignore", "pipe", "pipe"] }).toString();
      return { ok: /Verification: OK/.test(output), caSha256, output: output.trim(), tool: "openssl ts -verify" };
    } catch (e) {
      const err = e as { stdout?: Buffer; stderr?: Buffer };
      return { ok: false, caSha256, output: `${err.stdout?.toString() ?? ""}${err.stderr?.toString() ?? ""}`.trim().slice(0, 2000), tool: "openssl ts -verify" };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export { parseTimestampToken };
