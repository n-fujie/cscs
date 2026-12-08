/**
 * A small SMTP client (RFC 5321) with STARTTLS / implicit TLS and AUTH PLAIN, so the outbox can be
 * delivered without adding a dependency. Used by scripts/outbox.mts --send and by the tests against the
 * local capture server (scripts/mail-sink.mts). Plain-text delivery (SMTP_SECURE=none) is refused to any
 * host other than this machine.
 */
import net from "node:net";
import tls from "node:tls";
import { randomBytes } from "node:crypto";

export type SmtpConfig = {
  host: string;
  port: number;
  secure: "tls" | "starttls" | "none";
  user?: string;
  pass?: string;
  from: string;
  /** Name sent in EHLO. */
  helo?: string;
  timeoutMs?: number;
};

export type Mail = { to: string; subject: string; body: string; messageId?: string };

const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);
export const isLoopback = (host: string) => LOOPBACK.has(host.toLowerCase());

export function smtpConfigFromEnv(env: NodeJS.ProcessEnv = process.env): SmtpConfig | null {
  if (!env.SMTP_HOST || !env.MAIL_FROM) return null;
  const secure = (env.SMTP_SECURE ?? "starttls") as SmtpConfig["secure"];
  if (!["tls", "starttls", "none"].includes(secure)) throw new Error("SMTP_SECURE must be tls, starttls or none");
  return {
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT ?? (secure === "tls" ? 465 : secure === "none" ? 1025 : 587)),
    secure,
    user: env.SMTP_USER || undefined,
    pass: env.SMTP_PASS || undefined,
    from: env.MAIL_FROM,
  };
}

/** RFC 2047 encoded-word for non-ASCII headers. */
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);

const ADDR = /^[^\s<>@,;:"]+@[^\s<>@,;:"]+$/;

/** The message as sent: UTF-8 text, base64 body (so no line needs dot-stuffing). */
export function buildMessage(from: string, m: Mail, date = new Date()): string {
  if (!ADDR.test(m.to) || !ADDR.test(from)) throw new Error("bad address");
  if (/[\r\n]/.test(m.subject)) throw new Error("bad subject");
  const id = m.messageId ?? `<${randomBytes(12).toString("hex")}@${from.split("@")[1]}>`;
  const body = Buffer.from(m.body.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");
  return [
    `From: ${from}`,
    `To: ${m.to}`,
    `Subject: ${encodeHeader(m.subject)}`,
    `Date: ${date.toUTCString()}`,
    `Message-ID: ${id}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "Auto-Submitted: auto-generated",
    "",
    body,
  ].join("\r\n");
}

class Conn {
  private buf = "";
  private waiters: { res: (line: string) => void; rej: (e: Error) => void }[] = [];
  private failed: Error | null = null;
  constructor(public sock: net.Socket | tls.TLSSocket, private timeoutMs: number) {
    this.attach(sock);
  }
  attach(sock: net.Socket | tls.TLSSocket) {
    this.sock = sock;
    sock.setEncoding("utf8");
    sock.setTimeout(this.timeoutMs, () => sock.destroy(new Error("smtp timeout")));
    const fail = (e: Error) => { this.failed = e; for (const w of this.waiters.splice(0)) w.rej(e); };
    sock.on("error", fail);
    sock.on("close", () => fail(new Error("smtp connection closed")));
    sock.on("data", (d: string) => {
      this.buf += d;
      // A reply is complete at a line whose 4th character is a space ("250 ok"), not a dash ("250-").
      let m: RegExpMatchArray | null;
      while ((m = this.buf.match(/^((?:\d{3}-[^\r\n]*\r\n)*\d{3}(?: [^\r\n]*)?\r\n)/))) {
        this.buf = this.buf.slice(m[1].length);
        this.waiters.shift()?.res(m[1]);
      }
    });
  }
  /** Stops listening on the plain socket before TLS takes it over. */
  detach() {
    this.sock.removeAllListeners("data");
    this.sock.removeAllListeners("close");
    this.sock.removeAllListeners("error");
    this.sock.setTimeout(0);
  }
  reply(): Promise<string> {
    if (this.failed) return Promise.reject(this.failed);
    return new Promise((res, rej) => this.waiters.push({ res, rej }));
  }
  async cmd(line: string | null, expect: number[]): Promise<string> {
    const p = this.reply();
    if (line !== null) this.sock.write(line + "\r\n");
    const r = await p;
    const code = Number(r.slice(0, 3));
    if (!expect.includes(code)) throw new Error(`smtp ${code}: ${r.trim().split("\r\n").pop()}`);
    return r;
  }
}

/** Sends one message; resolves with the server's final reply line. */
export async function sendMail(cfg: SmtpConfig, m: Mail): Promise<string> {
  if (cfg.secure === "none" && !isLoopback(cfg.host)) throw new Error("plain SMTP is allowed only to this machine; use tls or starttls");
  const timeout = cfg.timeoutMs ?? 15000;
  const raw = cfg.secure === "tls"
    ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host })
    : net.connect({ host: cfg.host, port: cfg.port });
  const c = new Conn(raw, timeout);
  const helo = cfg.helo ?? "cscs-access.local";
  try {
    await c.cmd(null, [220]);
    let ehlo = await c.cmd(`EHLO ${helo}`, [250]);
    if (cfg.secure === "starttls") {
      if (!/STARTTLS/i.test(ehlo)) throw new Error("server does not offer STARTTLS");
      await c.cmd("STARTTLS", [220]);
      c.detach();
      const secured = tls.connect({ socket: raw as net.Socket, servername: cfg.host });
      await new Promise<void>((res, rej) => { secured.once("secureConnect", () => res()); secured.once("error", rej); });
      c.attach(secured);
      ehlo = await c.cmd(`EHLO ${helo}`, [250]);
    }
    if (cfg.user && cfg.pass) {
      if (cfg.secure === "none" && !isLoopback(cfg.host)) throw new Error("refusing to send credentials without TLS");
      await c.cmd(`AUTH PLAIN ${Buffer.from(`\0${cfg.user}\0${cfg.pass}`).toString("base64")}`, [235]);
    }
    await c.cmd(`MAIL FROM:<${cfg.from}>`, [250]);
    await c.cmd(`RCPT TO:<${m.to}>`, [250, 251]);
    await c.cmd("DATA", [354]);
    const done = await c.cmd(`${buildMessage(cfg.from, m)}\r\n.`, [250]);
    await c.cmd("QUIT", [221]).catch(() => "");
    return done.trim();
  } finally {
    c.sock.destroy();
  }
}
