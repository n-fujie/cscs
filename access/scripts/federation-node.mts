/**
 * Phase 11 §3: one independent RSRS federation node as a local process. Loopback only (127.0.0.1); the
 * node keeps its own identity, administrator token, event log and registry in its own directory.
 *   FED_ADMIN_TOKEN=<secret> npx tsx scripts/federation-node.mts --dir .federation/a --label A --rule r1 [--port 0]
 * The first line printed is `LISTENING <port> <nodeId> <pid>` (pid of the serving process). Admin calls carry `x-fed-admin: <token>`;
 * peers talk to POST /inbox with signed envelopes. There is no central server and no external exposure.
 */
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import path from "node:path";
import { FederationError, FederationNode, type Envelope } from "../src/lib/federation/node";

const arg = (k: string, d?: string) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const dir = path.resolve(arg("dir") ?? ".federation/node");
const token = process.env.FED_ADMIN_TOKEN;
if (!token || token.length < 16) { console.error("FED_ADMIN_TOKEN (16+ characters) is required"); process.exit(2); }
if (!existsSync(path.join(dir, "state.json"))) FederationNode.init(dir, arg("label") ?? "node", arg("rule") ?? "r1", token);

const HOST = "127.0.0.1";
async function post(url: string, body: unknown, ms = 3000) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) throw new FederationError("loopback_only", 422); // no external network
  const res = await fetch(`${url}/inbox`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new FederationError(String(j.error ?? `http_${res.status}`), res.status);
  return j as Envelope;
}
let node: FederationNode;
node = new FederationNode(dir, "", async (url, env) => {
  try { return await post(url, env); } catch (e) {
    if (e instanceof FederationError && e.code === "loopback_only") throw e;
    if (e instanceof FederationError) throw e; // the peer answered and refused: not a communication failure
    return null; // connection refused / timeout: communication failure
  }
});

const read = (req: import("node:http").IncomingMessage) => new Promise<Record<string, unknown>>((ok, bad) => {
  let s = ""; req.on("data", (c) => { s += c; if (s.length > 1_000_000) req.destroy(); });
  req.on("end", () => { try { ok(s ? JSON.parse(s) : {}); } catch { bad(new FederationError("bad_json", 400)); } });
});

const server = createServer(async (req, res) => {
  const send = (status: number, j: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(j)); };
  try {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "GET" && url.pathname === "/identity") return send(200, node.identity());
    if (req.method === "POST" && url.pathname === "/inbox") return send(200, await node.receive((await read(req)) as unknown as Envelope));
    const m = /^\/admin\/([a-z_]+)$/.exec(url.pathname);
    if (!m) return send(404, { error: "not_found" });
    node.checkAdmin(req.headers["x-fed-admin"] as string | undefined);
    if (req.method === "GET" && m[1] === "state") return send(200, node.publicState());
    const b = await read(req) as Record<string, any>;
    const ops: Record<string, () => unknown> = {
      add_peer: () => node.addPeer(String(b.url), async (u) => {
        if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(u)) throw new FederationError("loopback_only", 422);
        const r = await fetch(`${u}/identity`, { signal: AbortSignal.timeout(3000) }).catch(() => null);
        return r?.ok ? r.json() : null;
      }),
      ping: () => node.ping(String(b.peer)),
      rule: () => { node.setRuleVersion(String(b.version)); return { ruleVersion: b.version }; },
      resource: () => { node.registerResource(b as any); return { ok: true }; },
      operation: () => { node.addOperation(String(b.code)); return { ok: true }; },
      federation: () => node.signFederation(b as any),
      offer: () => node.offer(b as any),
      discharge: () => node.discharge(String(b.id)),
      reallocate: () => node.reallocate(String(b.code), String(b.to)),
      record: () => { node.createRecord(b as any); return { ok: true }; },
      share: () => node.share(String(b.recordId), String(b.to)),
      withdraw_share: () => node.withdrawShare(String(b.recordId)),
      exit: () => node.exit(),
      declare_successor: () => node.declareSuccessor(String(b.successor)),
      accept_succession: () => node.acceptSuccession(String(b.old)),
      superseded: () => { node.markSuperseded(String(b.successor)); return { ok: true }; },
    };
    const op = ops[m[1]];
    if (!op || req.method !== "POST") return send(404, { error: "not_found" });
    return send(200, await op());
  } catch (e) {
    if (e instanceof FederationError) return send(e.status, { error: e.code });
    return send(500, { error: "internal", detail: String((e as Error).message) });
  }
});
server.listen(Number(arg("port", "0")), HOST, () => {
  const a = server.address();
  const port = typeof a === "object" && a ? a.port : 0;
  node.url = `http://${HOST}:${port}`;
  console.log(`LISTENING ${port} ${node.state.nodeId} ${process.pid}`);
});
process.on("SIGTERM", () => server.close(() => process.exit(0)));
