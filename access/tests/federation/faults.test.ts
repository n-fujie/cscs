/**
 * Phase 12 §5: fault tolerance of a federation of independent local nodes (loopback only, no external network).
 * Communication cut (a frozen process), node stop and restart, lost replies and reconciliation, data races,
 * duplicate allocation, port takeover with a foreign key, a rogue peer, a rule (evaluator) swap, run-off after
 * the federation expires, and the stop of every single node in turn. Measurements go to research/out/phase12/.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { signEnvelope, type Envelope } from "@/lib/federation/node";

type N = { label: string; dir: string; token: string; port: number; id: string; url: string; pid: number; proc: ChildProcess };
const root = mkdtempSync(path.join(tmpdir(), "cscs-fedfault-"));
const TSX = path.resolve("node_modules/.bin/tsx");
const nodes: Record<string, N> = {};
const metrics: Record<string, unknown> = { measured: {}, notes: [] };
const M = metrics.measured as Record<string, unknown>;

function start(label: string, port = 0, rule = "r1", dirLabel = label): Promise<N> {
  const dir = path.join(root, dirLabel), token = `token-${dirLabel}-${"x".repeat(16)}`;
  const proc = spawn(TSX, ["scripts/federation-node.mts", "--dir", dir, "--label", label, "--rule", rule, "--port", String(port)], { env: { ...process.env, FED_ADMIN_TOKEN: token }, stdio: ["ignore", "pipe", "pipe"] });
  return new Promise((ok, bad) => {
    let out = "";
    const t = setTimeout(() => bad(new Error(`node ${label} did not start: ${out}`)), 20000);
    proc.stderr!.on("data", (c) => { out += c; });
    proc.stdout!.on("data", (c) => {
      out += c;
      const m = /LISTENING (\d+) (N-[0-9a-f]+) (\d+)/.exec(out);
      if (m) { clearTimeout(t); const n = { label, dir, token, port: +m[1], id: m[2], url: `http://127.0.0.1:${m[1]}`, pid: +m[3], proc }; nodes[label] = n; ok(n); }
    });
  });
}
const stop = (n: N) => new Promise<void>((ok) => { if (n.proc.exitCode !== null) return ok(); n.proc.once("exit", () => ok()); n.proc.kill("SIGTERM"); });
const kill9 = (n: N) => new Promise<void>((ok) => { n.proc.once("exit", () => ok()); try { process.kill(n.pid, "SIGKILL"); } catch { /* gone */ } n.proc.kill("SIGKILL"); });

async function admin(n: N, op: string, body: unknown = {}, token = n.token) {
  const r = await fetch(`${n.url}/admin/${op}`, { method: op === "state" ? "GET" : "POST", headers: { "content-type": "application/json", "x-fed-admin": token }, body: op === "state" ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  return { status: r.status, body: await r.json() as any };
}
const state = async (n: N) => (await admin(n, "state")).body;
const inbox = (n: N, env: Envelope) => fetch(`${n.url}/inbox`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(env) });
const keyOf = (n: N) => JSON.parse(readFileSync(path.join(n.dir, "state.json"), "utf8")) as { nodeId: string; privateKey: string };
const future = (s: number) => new Date(Date.now() + s * 1000).toISOString();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function mesh(list: N[]) { for (const a of list) for (const b of list) if (a !== b) expect((await admin(a, "add_peer", { url: b.url })).status).toBe(200); }
async function federate(id: string, list: N[], rule = "r1", secs = 3600) {
  const doc = { id, members: list.map((n) => n.id), ruleVersion: rule, expiresAt: future(secs) };
  for (const n of list) await admin(n, "federation", doc);
  for (const n of list) expect((await state(n)).federation.status).toBe("active");
}
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))] * 100) / 100; };

/** Every event line parses; state.json parses; and per provider, the beneficiary holds every accepted commitment. */
async function integrity(list: N[]) {
  const report: Record<string, unknown> = {};
  for (const n of list) {
    const lines = readFileSync(path.join(n.dir, "events.jsonl"), "utf8").split("\n").filter(Boolean);
    const bad = lines.filter((l) => { try { JSON.parse(l); return false; } catch { return true; } }).length;
    const snap = readFileSync(path.join(n.dir, "state.json"), "utf8");
    JSON.parse(snap);
    report[n.label] = { events: lines.length, unparsable: bad, stateSha256: createHash("sha256").update(snap).digest("hex").slice(0, 16) };
    expect(bad).toBe(0);
  }
  const states = Object.fromEntries(await Promise.all(list.map(async (n) => [n.id, await state(n)] as const)));
  let pairs = 0, mismatches = 0;
  for (const [pid, s] of Object.entries(states)) {
    for (const c of s.commitments as any[]) {
      const b = states[c.beneficiary]; if (!b) continue;
      pairs++;
      if (!(b.received as any[]).some((r) => r.id === c.id && r.status !== undefined)) mismatches++;
    }
    // Physical capacity per (physicalRef, period) is never exceeded by outstanding promises plus reserved offers.
    const used = new Map<string, number>();
    for (const c of s.commitments as any[]) if (c.status === "outstanding") used.set(`${c.physicalRef}|${c.period}`, (used.get(`${c.physicalRef}|${c.period}`) ?? 0) + c.amount);
    for (const o of s.offers as any[]) if (o.state === "unacknowledged") used.set(`${o.physicalRef}|${o.period}`, (used.get(`${o.physicalRef}|${o.period}`) ?? 0) + o.amount);
    for (const [k, v] of used) {
      const cap = Math.min(...Object.values(s.resources as Record<string, any>).filter((r) => r.physicalRef === k.split("|")[0]).map((r) => r.capacity));
      expect(v, `${pid} ${k}`).toBeLessThanOrEqual(cap);
    }
  }
  // Every beneficiary record names a provider that recorded the same commitment (when that provider is in the list).
  let orphans = 0;
  for (const s of Object.values(states)) for (const r of s.received as any[]) { const p = states[r.provider]; if (p && !(p.commitments as any[]).some((c) => c.id === r.id)) orphans++; }
  return { nodes: report, providerBeneficiaryPairs: pairs, mismatches, orphans };
}

beforeAll(async () => {
  await Promise.all(["A", "B", "C", "D"].map((l) => start(l)));
  await mesh([nodes.A, nodes.B, nodes.C, nodes.D]);
  await federate("FF1", [nodes.A, nodes.B, nodes.C, nodes.D]);
  for (const n of [nodes.A, nodes.B, nodes.C, nodes.D]) await admin(n, "resource", { id: `slot-${n.label}`, physicalRef: `instrument:${n.label}`, kind: "instrument_hours", capacity: 4 });
}, 90000);
afterAll(async () => {
  for (const n of Object.values(nodes)) { try { process.kill(n.pid, "SIGCONT"); } catch { /* not stopped */ } }
  await Promise.all(Object.values(nodes).map(stop));
  mkdirSync("research/out/phase12", { recursive: true });
  writeFileSync("research/out/phase12/federation.json", JSON.stringify(metrics, null, 1));
  rmSync(root, { recursive: true, force: true });
});

describe("Phase 12 — federation fault tolerance on one machine (loopback)", () => {
  it("measures inter-node latency (signed hello round trip, admin to peer and back)", async () => {
    const ms: number[] = [];
    for (let k = 0; k < 40; k++) { const t = performance.now(); expect((await admin(nodes.A, "ping", { peer: nodes.B.id })).body.reachable).toBe(true); ms.push(performance.now() - t); }
    M.pingRoundTripMs = { n: ms.length, median: pct(ms, 0.5), p95: pct(ms, 0.95), max: pct(ms, 1) };
    const off: number[] = [];
    for (let k = 0; k < 10; k++) { const t = performance.now(); expect((await admin(nodes.C, "offer", { requestId: `lat-${k}`, resourceId: "slot-C", period: `L${k}`, amount: 1, to: nodes.D.id })).body.state).toBe("accepted"); off.push(performance.now() - t); }
    M.offerRoundTripMs = { n: off.length, median: pct(off, 0.5), p95: pct(off, 0.95) };
  }, 60000);

  it("data race: concurrent offers never exceed physical capacity; two pools racing for one slot get one promise", async () => {
    const tries = await Promise.all([nodes.B, nodes.C, nodes.D, nodes.B, nodes.C, nodes.D, nodes.B, nodes.C].map((to, k) =>
      admin(nodes.A, "offer", { requestId: `race-${k}`, resourceId: "slot-A", period: "W1", amount: 1, to: to.id })));
    const accepted = tries.filter((t) => t.body.state === "accepted").length;
    expect(accepted).toBe(4);
    expect(tries.filter((t) => t.body.error === "capacity_exceeded").length).toBe(4);
    // A and C both register the same physical bench and race to promise it to B for the same period.
    await admin(nodes.A, "resource", { id: "bench-a", physicalRef: "bench:shared", kind: "bench_hours", capacity: 1 });
    await admin(nodes.C, "resource", { id: "bench-c", physicalRef: "bench:shared", kind: "bench_hours", capacity: 1 });
    const [x, y] = await Promise.all([
      admin(nodes.A, "offer", { requestId: "bench-1", resourceId: "bench-a", period: "W1", amount: 1, to: nodes.B.id }),
      admin(nodes.C, "offer", { requestId: "bench-2", resourceId: "bench-c", period: "W1", amount: 1, to: nodes.B.id }),
    ]);
    expect([x.body.state, y.body.state].sort()).toEqual(["accepted", "declined"]);
    expect([x.body.reason, y.body.reason]).toContain("duplicate_physical_commitment");
    expect((await state(nodes.B)).received.filter((r: any) => r.physicalRef === "bench:shared" && r.period === "W1")).toHaveLength(1);
    M.race = { concurrentOffers: tries.length, accepted, capacity: 4, benchRace: [x.body.state, y.body.state] };
  }, 60000);

  it("communication cut with a lost reply: capacity stays reserved, and reconnection reconciles both sides", async () => {
    process.kill(nodes.B.pid, "SIGSTOP"); // frozen: the request is queued by the kernel, the reply never comes in time
    const o = await admin(nodes.A, "offer", { requestId: "cut-1", resourceId: "slot-A", period: "W2", amount: 3, to: nodes.B.id });
    expect(o.body.state).toBe("unacknowledged");
    expect((await state(nodes.A)).peers[nodes.B.id].status).toBe("unreachable");
    // While unacknowledged, the 3 hours stay reserved: another promise of the slot for W2 cannot overbook it.
    expect((await admin(nodes.A, "offer", { requestId: "cut-2", resourceId: "slot-A", period: "W2", amount: 2, to: nodes.C.id })).body.error).toBe("capacity_exceeded");
    expect((await admin(nodes.A, "offer", { requestId: "cut-3", resourceId: "slot-A", period: "W2", amount: 1, to: nodes.C.id })).body.state).toBe("accepted");
    // The others keep working while B is frozen.
    expect((await admin(nodes.C, "offer", { requestId: "cut-cd", resourceId: "slot-C", period: "W2", amount: 1, to: nodes.D.id })).body.state).toBe("accepted");
    const t0 = performance.now();
    process.kill(nodes.B.pid, "SIGCONT");
    let rec: any = null;
    for (let k = 0; k < 40 && !(rec?.reachable); k++) { rec = (await admin(nodes.A, "ping", { peer: nodes.B.id })).body; if (!rec.reachable) await sleep(100); }
    M.reconnectReconcileMs = Math.round(performance.now() - t0);
    expect(rec.reachable).toBe(true);
    expect(rec.reconciled).toEqual([{ requestId: "cut-1", state: "accepted" }]);
    const a = await state(nodes.A), b = await state(nodes.B);
    const c = a.commitments.find((x: any) => x.requestId === "cut-1");
    expect(c.status).toBe("outstanding");
    expect(b.received.filter((r: any) => r.id === c.id)).toHaveLength(1); // the queued offer was accepted exactly once
  }, 60000);

  it("any single node may stop (kill -9): the others keep transacting, and the stopped node restarts with its store intact", async () => {
    const recovery: Record<string, number> = {};
    for (const label of ["A", "B", "C", "D"]) {
      const n = nodes[label], port = n.port, before = readFileSync(path.join(n.dir, "state.json"), "utf8");
      await kill9(n);
      const up = ["A", "B", "C", "D"].filter((l) => l !== label).map((l) => nodes[l]);
      const r = await admin(up[0], "offer", { requestId: `solo-${label}`, resourceId: `slot-${up[0].label}`, period: `S-${label}`, amount: 1, to: up[1].id });
      expect(r.body.state).toBe("accepted");
      const t0 = performance.now();
      const back = await start(label, port);
      expect(back.id).toBe(n.id);
      expect(readFileSync(path.join(back.dir, "state.json"), "utf8")).toBe(before); // nothing lost, nothing half-written
      let ok = false;
      for (let k = 0; k < 40 && !ok; k++) { ok = (await admin(up[0], "ping", { peer: back.id })).body.reachable; if (!ok) await sleep(100); }
      expect(ok).toBe(true);
      recovery[label] = Math.round(performance.now() - t0);
    }
    M.restartToReachableMs = recovery;
  }, 180000);

  it("a different key on a known node's port is refused (signature mismatch); the true node is accepted again", async () => {
    const B = nodes.B, port = B.port, knownKey = (await state(nodes.A)).peers[B.id].publicKey;
    await stop(B);
    const rogue = await start("R-on-B-port", port, "r1", "rogue-port");
    const r = await admin(nodes.A, "ping", { peer: B.id });
    // The impostor either refuses an envelope addressed to B or answers with a key that is not B's: refused both ways.
    expect(["wrong_recipient", "bad_reply_signature"]).toContain(r.body.error);
    expect(r.body.reachable).toBeUndefined();
    expect((await state(nodes.A)).peers[B.id].publicKey).toBe(knownKey); // the known key is not replaced by whoever holds the port
    await stop(rogue); delete nodes["R-on-B-port"];
    await start("B", port);
    expect((await admin(nodes.A, "ping", { peer: B.id })).body.reachable).toBe(true);
  }, 60000);

  it("a rogue peer that is not a federation member cannot commit, forge a succession or speak for another node", async () => {
    const R = await start("R");
    await admin(nodes.A, "add_peer", { url: R.url }); await admin(R, "add_peer", { url: nodes.A.url }); // contact, not membership
    const rk = keyOf(R);
    const offer = { id: "rogue-offer", requestId: "rogue", resourceId: "x", physicalRef: "instrument:A", period: "W9", amount: 99, provider: R.id, beneficiary: nodes.A.id, ruleVersion: "r1", state: "pending" };
    const dec = await (await inbox(nodes.A, signEnvelope(rk, nodes.A.id, "offer", { offer }))).json() as Envelope;
    expect(dec.type).toBe("decline"); expect(dec.body.reason).toBe("peer_not_member");
    const forgedSucc = signEnvelope(rk, nodes.A.id, "succession_accept", { handover: { old: nodes.B.id, successor: R.id, ruleVersion: "r1", outstanding: [] }, oldSig: "AAAA", newSig: "AAAA" });
    const s = await (await inbox(nodes.A, forgedSucc)).json() as Envelope;
    expect(s.body.result).toBe("bad_signature");
    expect((await state(nodes.A)).peers[nodes.B.id].status).toBe("active");
    const spoof = { ...signEnvelope(rk, nodes.A.id, "exit", { outstanding: 0 }), from: nodes.C.id }; // R's signature claiming to be C
    expect((await inbox(nodes.A, spoof)).status).toBe(401);
    expect((await state(nodes.A)).peers[nodes.C.id].status).toBe("active");
    await stop(R); delete nodes.R;
  }, 60000);

  it("evaluator (rule) swap: no new commitments until every member signs the new rules; old obligations stay owed", async () => {
    const owedBefore = (await state(nodes.B)).received.filter((r: any) => r.status === "outstanding").length;
    for (const n of [nodes.A, nodes.B, nodes.C, nodes.D]) await admin(n, "rule", { version: "r2" });
    const doc = { id: "FF2", members: [nodes.A.id, nodes.B.id, nodes.C.id, nodes.D.id], ruleVersion: "r2", expiresAt: future(3600) };
    await admin(nodes.A, "federation", doc); await admin(nodes.B, "federation", doc);
    expect((await admin(nodes.A, "offer", { requestId: "swap-1", resourceId: "slot-A", period: "W3", amount: 1, to: nodes.B.id })).body.error).toBe("federation_not_active");
    await admin(nodes.C, "federation", doc); await admin(nodes.D, "federation", doc);
    expect((await state(nodes.A)).federation.status).toBe("active");
    expect((await admin(nodes.A, "offer", { requestId: "swap-2", resourceId: "slot-A", period: "W3", amount: 1, to: nodes.B.id })).body.state).toBe("accepted");
    expect((await state(nodes.B)).received.filter((r: any) => r.status === "outstanding").length).toBe(owedBefore + 1);
  }, 60000);

  it("run-off after the federation expires: nothing new, every outstanding obligation can still be discharged", async () => {
    await federate("FF3", [nodes.A, nodes.B, nodes.C, nodes.D], "r2", 2);
    expect((await admin(nodes.D, "offer", { requestId: "ro-1", resourceId: "slot-D", period: "W4", amount: 1, to: nodes.A.id })).body.state).toBe("accepted");
    await sleep(2300);
    expect((await admin(nodes.D, "offer", { requestId: "ro-2", resourceId: "slot-D", period: "W5", amount: 1, to: nodes.A.id })).body.error).toBe("federation_expired");
    const before = await integrity([nodes.A, nodes.B, nodes.C, nodes.D]);
    let discharged = 0;
    for (const n of [nodes.A, nodes.B, nodes.C, nodes.D]) for (const c of (await state(n)).commitments.filter((x: any) => x.status === "outstanding")) {
      expect((await admin(n, "discharge", { id: c.id })).body.status).toBe("discharged"); discharged++;
    }
    expect(discharged).toBeGreaterThan(0);
    M.runOff = { discharged };
    M.integrity = before;
    expect(before.mismatches).toBe(0);
    expect(before.orphans).toBe(0);
  }, 60000);
});
