/**
 * Local mail capture (development and tests only). An SMTP server bound to 127.0.0.1 that accepts every
 * message and keeps it in memory (and, if a folder is given, as .eml files). Nothing is relayed.
 * Run it with `npm run mail:sink`; deliver the outbox to it with SMTP_HOST=127.0.0.1 SMTP_PORT=1025
 * SMTP_SECURE=none MAIL_FROM=noreply@cscs.localhost npm run outbox -- --send.
 */
import net from "node:net";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Captured = { from: string; to: string[]; raw: string; subject: string; text: string; at: Date };

function decodeSubject(raw: string) {
  const h = raw.match(/^Subject: (.*)$/m)?.[1] ?? "";
  return h.replace(/=\?UTF-8\?B\?([^?]+)\?=/gi, (_, b) => Buffer.from(b, "base64").toString("utf8"));
}
function decodeText(raw: string) {
  const [head, ...rest] = raw.split("\r\n\r\n");
  const body = rest.join("\r\n\r\n");
  return /Content-Transfer-Encoding: base64/i.test(head) ? Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8") : body;
}

export function startSink(port = 1025, dir?: string): Promise<{ port: number; messages: Captured[]; close: () => Promise<void> }> {
  const messages: Captured[] = [];
  if (dir) mkdirSync(dir, { recursive: true });
  const server = net.createServer((sock) => {
    sock.setEncoding("utf8");
    let buf = "", from = "", to: string[] = [], data: string | null = null;
    const say = (l: string) => sock.write(l + "\r\n");
    say("220 cscs-mail-sink ESMTP (local capture, nothing is relayed)");
    sock.on("data", (d: string) => {
      buf += d;
      let i: number;
      while ((i = buf.indexOf("\r\n")) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (data !== null) {
          if (line === ".") {
            const raw = data.replace(/\r\n$/, "");
            const m: Captured = { from, to, raw, subject: decodeSubject(raw), text: decodeText(raw), at: new Date() };
            messages.push(m);
            if (dir) writeFileSync(join(dir, `${m.at.toISOString().replace(/[:.]/g, "-")}-${messages.length}.eml`), raw);
            data = null; from = ""; to = [];
            say("250 2.0.0 captured");
          } else data += (line.startsWith("..") ? line.slice(1) : line) + "\r\n";
          continue;
        }
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === "EHLO") say("250-cscs-mail-sink\r\n250 AUTH PLAIN");
        else if (cmd === "HELO") say("250 cscs-mail-sink");
        else if (cmd === "AUTH") say("235 2.7.0 accepted (local sink)");
        else if (cmd === "MAIL") { from = line.match(/<([^>]*)>/)?.[1] ?? ""; say("250 ok"); }
        else if (cmd === "RCPT") { to.push(line.match(/<([^>]*)>/)?.[1] ?? ""); say("250 ok"); }
        else if (cmd === "DATA") { data = ""; say("354 end with <CRLF>.<CRLF>"); }
        else if (cmd === "RSET") { from = ""; to = []; say("250 ok"); }
        else if (cmd === "NOOP") say("250 ok");
        else if (cmd === "QUIT") { say("221 bye"); sock.end(); }
        else say("502 not implemented");
      }
    });
    sock.on("error", () => {});
  });
  return new Promise((res, rej) => {
    server.once("error", rej);
    server.listen(port, "127.0.0.1", () => {
      const addr = server.address() as net.AddressInfo;
      res({ port: addr.port, messages, close: () => new Promise((r) => server.close(() => r())) });
    });
  });
}
