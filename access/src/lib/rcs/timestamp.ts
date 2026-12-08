/**
 * Independent timestamp tokens (RFC 3161), checked in two separate steps.
 *
 * 1. In the application (this file, no external service): parse the token, read the hash algorithm,
 *    the message imprint and the time the authority states, and compare the imprint with the
 *    evidence's SHA-256. A match shows that this token was issued for this hash. It does NOT show that
 *    the token is genuine: the signature and the authority's certificate are not checked here.
 * 2. By an operator (scripts/verify-timestamp.mts): check the signature with local OpenSSL against a
 *    CA certificate the operator supplies. Only that step can set the state to "verified", and the
 *    record says which CA certificate (by SHA-256) it was checked against.
 *
 * OpenTimestamps proofs are not parsed; they stay "asserted, not verified".
 */

type Node = { tag: number; start: number; end: number; hdr: number };

function readNode(b: Uint8Array, off: number): Node {
  if (off + 2 > b.length) throw new Error("truncated");
  const tag = b[off];
  let len = b[off + 1], hdr = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || off + 2 + n > b.length) throw new Error("unsupported length");
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[off + 2 + i];
    hdr += n;
  }
  const start = off + hdr, end = start + len;
  if (end > b.length) throw new Error("truncated");
  return { tag, start, end, hdr };
}
function children(b: Uint8Array, n: Node): Node[] {
  const out: Node[] = [];
  for (let off = n.start; off < n.end;) { const c = readNode(b, off); out.push(c); off = c.end; }
  return out;
}
function oid(b: Uint8Array, n: Node): string {
  const v = b.subarray(n.start, n.end);
  const parts = [Math.floor(v[0] / 40), v[0] % 40];
  let x = 0;
  for (let i = 1; i < v.length; i++) { x = x * 128 + (v[i] & 0x7f); if (!(v[i] & 0x80)) { parts.push(x); x = 0; } }
  return parts.join(".");
}
const hex = (v: Uint8Array) => [...v].map((x) => x.toString(16).padStart(2, "0")).join("");

const OID_SIGNED_DATA = "1.2.840.113549.1.7.2";
const OID_TSTINFO = "1.2.840.113549.1.9.16.1.4";
const HASHES: Record<string, string> = { "2.16.840.1.101.3.4.2.1": "sha256", "2.16.840.1.101.3.4.2.2": "sha384", "2.16.840.1.101.3.4.2.3": "sha512", "1.3.14.3.2.26": "sha1" };

export type TstInfo = { hashAlgorithm: string; imprint: string; genTime: string; serial: string; policy: string };

/** Parses a base64 TimeStampResp or TimeStampToken and returns the TSTInfo fields. Throws if unreadable. */
export function parseTimestampToken(base64: string): TstInfo {
  const b = Uint8Array.from(Buffer.from(base64.replace(/-----[^-]+-----|\s+/g, ""), "base64"));
  let top = readNode(b, 0);
  let kids = children(b, top);
  // TimeStampResp = SEQUENCE { status PKIStatusInfo (SEQUENCE), timeStampToken ContentInfo }
  if (kids[0]?.tag === 0x30 && kids[1]?.tag === 0x30) { top = kids[1]; kids = children(b, top); }
  if (kids[0]?.tag !== 0x06 || oid(b, kids[0]) !== OID_SIGNED_DATA || kids[1]?.tag !== 0xa0) throw new Error("not a signed timestamp token");
  const signed = children(b, kids[1])[0];
  const encap = children(b, signed).find((n, i) => i > 0 && n.tag === 0x30);
  if (!encap) throw new Error("no encapsulated content");
  const ek = children(b, encap);
  if (ek[0]?.tag !== 0x06 || oid(b, ek[0]) !== OID_TSTINFO || ek[1]?.tag !== 0xa0) throw new Error("content is not TSTInfo");
  const octet = children(b, ek[1])[0];
  if (octet?.tag !== 0x04) throw new Error("TSTInfo is not an octet string");
  const tst = readNode(b, octet.start);
  const t = children(b, tst);
  // TSTInfo = SEQUENCE { version, policy OID, messageImprint, serialNumber, genTime, ... }
  const [, policy, imprint, serial, gen] = t;
  const [alg, hashed] = children(b, imprint);
  const algOid = oid(b, children(b, alg)[0]);
  if (gen?.tag !== 0x18) throw new Error("no genTime");
  const g = Buffer.from(b.subarray(gen.start, gen.end)).toString("ascii");
  const m = g.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\.\d+)?Z$/);
  if (!m) throw new Error("genTime format");
  return {
    hashAlgorithm: HASHES[algOid] ?? algOid,
    imprint: hex(b.subarray(hashed.start, hashed.end)),
    genTime: new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7] ?? ""}Z`).toISOString(),
    serial: hex(b.subarray(serial.start, serial.end)),
    policy: oid(b, policy),
  };
}

export type TimestampCheck =
  | { status: "imprint_matches"; info: TstInfo; note: string }
  | { status: "imprint_mismatch"; info: TstInfo; note: string }
  | { status: "unparseable"; error: string; note: string };

/** Pure: does the token's imprint equal the evidence hash? Never claims the token is genuine. */
export function checkTimestamp(evidenceSha256: string | null, tokenBase64: string): TimestampCheck {
  let info: TstInfo;
  try { info = parseTimestampToken(tokenBase64); } catch (e) {
    return { status: "unparseable", error: (e as Error).message, note: "The token could not be read as an RFC 3161 timestamp. OpenTimestamps proofs are not parsed." };
  }
  const match = !!evidenceSha256 && info.hashAlgorithm === "sha256" && info.imprint === evidenceSha256.toLowerCase();
  return match
    ? { status: "imprint_matches", info, note: "The token was issued for this hash. Its signature and the authority's certificate have not been verified." }
    : { status: "imprint_mismatch", info, note: info.hashAlgorithm !== "sha256" ? `The token uses ${info.hashAlgorithm}; this record stores SHA-256.` : "The token was issued for a different hash." };
}
