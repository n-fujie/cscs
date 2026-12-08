/**
 * Phase 11 §3: independent RSRS nodes as separate processes on this machine (loopback only).
 * Each node has its own directory (store), its own Ed25519 key, its own administrator token and its own registry.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { signEnvelope, type Envelope } from "@/lib/federation/node";

type N = { label: string; dir: string; token: string; port: number; id: string; url: string; proc: ChildProcess };
const root = mkdtempSync(path.join(tmpdir(), "cscs-fed-"));
const TSX = path.resolve("node_modules/.bin/tsx");
const nodes: Record<string, N> = {};

function start(label: string, port = 0, rule = "r1"): Promise<N> {
  const dir = path.join(root, label), token = `token-${label}-${"x".repeat(16)}`;
  const proc = spawn(TSX, ["scripts/federation-node.mts", "--dir", dir, "--label", label, "--rule", rule, "--port", String(port)], { env: { ...process.env, FED_ADMIN_TOKEN: token }, stdio: ["ignore", "pipe", "pipe"] });
  return new Promise((ok, bad) => {
    let out = "";
    const t = setTimeout(() => bad(new Error(`node ${label} did not start: ${out}`)), 15000);
    proc.stderr!.on("data", (c) => { out += c; });
    proc.stdout!.on("data", (c) => {
      out += c;
      const m = /LISTENING (\d+) (N-[0-9a-f]+)/.exec(out);
      if (m) { clearTimeout(t); const n = { label, dir, token, port: +m[1], id: m[2], url: `http://127.0.0.1:${m[1]}`, proc }; nodes[label] = n; ok(n); }
    });
  });
}
const stop = (n: N) => new Promise<void>((ok) => { n.proc.once("exit", () => ok()); n.proc.kill("SIGTERM"); });

async function admin(n: N, op: string, body: unknown = {}, token = n.token) {
  const r = await fetch(`${n.url}/admin/${op}`, { method: op === "state" ? "GET" : "POST", headers: { "content-type": "application/json", "x-fed-admin": token }, body: op === "state" ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() as any };
}
const state = async (n: N) => (await admin(n, "state")).body;
const inbox = (n: N, env: Envelope) => fetch(`${n.url}/inbox`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(env) });
const keyOf = (n: N) => JSON.parse(readFileSync(path.join(n.dir, "state.json"), "utf8")) as { nodeId: string; privateKey: string };
const future = (s: number) => new Date(Date.now() + s * 1000).toISOString();

async function mesh(list: N[]) {
  for (const a of list) for (const b of list) if (a !== b) expect((await admin(a, "add_peer", { url: b.url })).status).toBe(200);
}

beforeAll(async () => {
  await Promise.all(["A", "B", "C"].map((l) => start(l)));
  await mesh([nodes.A, nodes.B, nodes.C]);
}, 60000);
afterAll(async () => { await Promise.all(Object.values(nodes).filter((n) => n.proc.exitCode === null).map(stop)); rmSync(root, { recursive: true, force: true }); });

describe("RSRS federation of independent local nodes", () => {
  it("binds only to loopback and keeps a separate identity and store per node", async () => {
    const ids = new Set(Object.values(nodes).map((n) => n.id));
    expect(ids.size).toBe(3);
    for (const n of Object.values(nodes)) { expect(n.url.startsWith("http://127.0.0.1:")).toBe(true); expect(keyOf(n).nodeId).toBe(n.id); }
    expect((await admin(nodes.A, "add_peer", { url: "http://example.org:80" })).body.error).toBe("loopback_only");
  });

  it("has no central administrator: one node's token cannot run another node, and a federation is active only when every member signed", async () => {
    expect((await admin(nodes.B, "resource", { id: "x", physicalRef: "x", kind: "k", capacity: 1 }, nodes.A.token)).status).toBe(403);
    const doc = { id: "F1", members: [nodes.A.id, nodes.B.id, nodes.C.id], ruleVersion: "r1", expiresAt: future(3600) };
    const first = await admin(nodes.A, "federation", doc);
    expect(first.body.status).toBe("pending");
    await admin(nodes.B, "federation", doc);
    expect((await state(nodes.A)).federation.status).toBe("pending");
    await admin(nodes.C, "federation", doc);
    for (const n of [nodes.A, nodes.B, nodes.C]) expect((await state(n)).federation.status).toBe("active");
    const bad = await admin(nodes.A, "offer", { requestId: "before-resources", resourceId: "none", period: "P1", amount: 1, to: nodes.B.id });
    expect(bad.body.error).toBe("unknown_resource");
  });

  it("provides resources across nodes only on the beneficiary's signed acceptance, idempotently and within physical capacity", async () => {
    await admin(nodes.A, "resource", { id: "sem-slot", physicalRef: "instrument:SEM-1", kind: "instrument_hours", capacity: 4 });
    await admin(nodes.A, "resource", { id: "microscope-time", physicalRef: "instrument:SEM-1", kind: "instrument_hours", capacity: 4 }); // second name, same machine
    const o1 = await admin(nodes.A, "offer", { requestId: "q1", resourceId: "sem-slot", period: "2026-W50", amount: 3, to: nodes.B.id });
    expect(o1.body.state).toBe("accepted");
    expect((await state(nodes.B)).received).toHaveLength(1);
    const again = await admin(nodes.A, "offer", { requestId: "q1", resourceId: "sem-slot", period: "2026-W50", amount: 3, to: nodes.B.id });
    expect(again.body.idempotent).toBe(true);
    expect((await state(nodes.A)).commitments).toHaveLength(1);
    // A different name on the same physical instrument does not create new capacity.
    const over = await admin(nodes.A, "offer", { requestId: "q2", resourceId: "microscope-time", period: "2026-W50", amount: 2, to: nodes.C.id });
    expect(over.body.error).toBe("capacity_exceeded");
    const fits = await admin(nodes.A, "offer", { requestId: "q3", resourceId: "microscope-time", period: "2026-W50", amount: 1, to: nodes.C.id });
    expect(fits.body.state).toBe("accepted");
  });

  it("refuses a second promise of the same physical slot from another pool (duplicate allocation)", async () => {
    await admin(nodes.C, "resource", { id: "shared-sem", physicalRef: "instrument:SEM-1", kind: "instrument_hours", capacity: 4 });
    const dup = await admin(nodes.C, "offer", { requestId: "c1", resourceId: "shared-sem", period: "2026-W50", amount: 1, to: nodes.B.id });
    expect(dup.body.state).toBe("declined");
    expect(dup.body.reason).toBe("duplicate_physical_commitment");
    const other = await admin(nodes.C, "offer", { requestId: "c2", resourceId: "shared-sem", period: "2026-W51", amount: 1, to: nodes.B.id });
    expect(other.body.state).toBe("accepted");
  });

  it("reallocates an operation to another node with a signed acknowledgement", async () => {
    await admin(nodes.B, "operation", { code: "assay-7" });
    expect((await admin(nodes.B, "reallocate", { code: "assay-7", to: nodes.C.id })).body.state).toBe("moved");
    expect((await state(nodes.B)).operations["assay-7"].status).toBe("moved_out");
    expect((await state(nodes.C)).operations["assay-7"]).toMatchObject({ status: "moved_in", peer: nodes.B.id });
    expect((await admin(nodes.B, "reallocate", { code: "assay-7", to: nodes.C.id })).body.error).toBe("operation_not_here");
  });

  it("verifies signatures between nodes: forged, tampered and replayed envelopes are refused", async () => {
    const a = keyOf(nodes.A);
    const env = signEnvelope(a, nodes.B.id, "hello", {});
    expect((await inbox(nodes.B, env)).status).toBe(200);
    expect((await inbox(nodes.B, env)).status).toBe(409); // replay
    const tampered = { ...signEnvelope(a, nodes.B.id, "share", { recordId: "r", content: "x", scope: "s" }), body: { recordId: "r", content: "changed", scope: "s" } };
    expect((await inbox(nodes.B, tampered)).status).toBe(401);
    const forged = { ...signEnvelope(keyOf(nodes.C), nodes.B.id, "hello", {}), from: nodes.A.id }; // C's key claiming to be A
    expect((await inbox(nodes.B, forged)).status).toBe(401);
    const stranger = { from: "N-0000000000000000", to: nodes.B.id, type: "hello", body: {}, nonce: "n", at: "", sig: "" } as Envelope;
    expect((await inbox(nodes.B, stranger)).status).toBe(403);
  });

  it("shares a record only within recorded consent and purges peer copies on withdrawal", async () => {
    await admin(nodes.A, "record", { id: "rec-1", content: "assay notes", scope: "replication of assay-7", recipients: [nodes.B.id], expiresAt: future(3600) });
    expect((await admin(nodes.A, "share", { recordId: "rec-1", to: nodes.C.id })).status).toBe(403);
    expect((await state(nodes.C)).held["rec-1"]).toBeUndefined();
    expect((await admin(nodes.A, "share", { recordId: "rec-1", to: nodes.B.id })).body.state).toBe("shared");
    expect((await state(nodes.B)).held["rec-1"].content).toBe("assay notes");
    const w = await admin(nodes.A, "withdraw_share", { recordId: "rec-1" });
    expect(w.body.purged).toEqual([nodes.B.id]);
    expect(w.body.unacknowledged).toEqual([]);
    expect((await state(nodes.B)).held["rec-1"]).toBeUndefined();
    expect((await admin(nodes.A, "share", { recordId: "rec-1", to: nodes.B.id })).body.error).toBe("consent_withdrawn");
  });

  it("on communication failure blocks new commitments but keeps existing obligations serviceable", async () => {
    const port = nodes.C.port;
    await stop(nodes.C);
    const o = await admin(nodes.A, "offer", { requestId: "q4", resourceId: "sem-slot", period: "2026-W52", amount: 1, to: nodes.C.id });
    expect(o.body.state).toBe("unacknowledged");
    expect((await state(nodes.A)).peers[nodes.C.id].status).toBe("unreachable");
    expect((await admin(nodes.A, "offer", { requestId: "q5", resourceId: "sem-slot", period: "2026-W52", amount: 1, to: nodes.C.id })).body.error).toBe("peer_unacknowledged");
    const toC = (await state(nodes.A)).commitments.find((c: any) => c.beneficiary === nodes.C.id);
    expect((await admin(nodes.A, "discharge", { id: toC.id })).body.status).toBe("discharged");
    await start("C", port);
    expect((await admin(nodes.A, "ping", { peer: nodes.C.id })).body.reachable).toBe(true);
    expect((await state(nodes.C)).operations["assay-7"].status).toBe("moved_in"); // its own store survived the restart
  });

  it("refuses commitments when rule versions differ", async () => {
    await admin(nodes.C, "rule", { version: "r2" });
    const o = await admin(nodes.A, "offer", { requestId: "q6", resourceId: "sem-slot", period: "2026-W53", amount: 1, to: nodes.C.id });
    expect(o.body).toMatchObject({ state: "declined", reason: "rule_mismatch" });
    await admin(nodes.C, "rule", { version: "r1" });
  });

  it("migrates a node to a successor that accepts its outstanding obligations; peers verify both signatures", async () => {
    const D = await start("D");
    await mesh([nodes.A, nodes.B, nodes.C, D]);
    const before = (await state(nodes.A)).commitments.filter((c: any) => c.status === "outstanding");
    expect(before.length).toBeGreaterThan(0);
    expect((await admin(nodes.A, "declare_successor", { successor: D.id })).body.state).toBe("awaiting_successor_acceptance");
    const acc = await admin(D, "accept_succession", { old: nodes.A.id });
    expect(acc.body.obligations).toBe(before.length);
    expect(Object.values(acc.body.told)).toContain("recorded");
    await admin(nodes.A, "superseded", { successor: D.id });
    const b = await state(nodes.B);
    expect(b.peers[nodes.A.id]).toMatchObject({ status: "superseded", successor: D.id });
    const owed = b.received.find((c: any) => c.requestId === "q1");
    expect(owed.provider).toBe(D.id);
    expect(owed.obligorHistory).toEqual([nodes.A.id, D.id]);
    expect((await admin(nodes.A, "offer", { requestId: "q7", resourceId: "sem-slot", period: "2027-W01", amount: 1, to: nodes.B.id })).body.error).toBe("node_superseded");
    // The successor cannot make new commitments until every remaining member signs a new agreement.
    const doc = { id: "F2", members: [nodes.B.id, nodes.C.id, D.id], ruleVersion: "r1", expiresAt: future(3600) };
    for (const n of [D, nodes.B, nodes.C]) await admin(n, "federation", doc);
    expect((await state(D)).federation.status).toBe("active");
  });

  it("node exit stops new commitments while its outstanding obligations remain owed", async () => {
    const ex = await admin(nodes.C, "exit");
    expect(ex.body.exited).toBe(true);
    expect(ex.body.outstanding).toBeGreaterThan(0); // the W51 slot C promised to B
    expect((await state(nodes.B)).peers[nodes.C.id].status).toBe("exited");
    expect((await state(nodes.B)).received.some((c: any) => c.provider === nodes.C.id && c.status === "outstanding")).toBe(true);
    expect((await admin(nodes.C, "offer", { requestId: "c3", resourceId: "shared-sem", period: "2027-W02", amount: 1, to: nodes.B.id })).body.error).toBe("node_exited");
    const owed = (await state(nodes.C)).commitments.find((c: any) => c.status === "outstanding");
    expect((await admin(nodes.C, "discharge", { id: owed.id })).body.status).toBe("discharged");
  });

  it("an expired federation admits no new commitments; existing ones are unaffected", async () => {
    const D = nodes.D;
    await admin(D, "resource", { id: "bench", physicalRef: "bench:1", kind: "bench_hours", capacity: 5 });
    const doc = { id: "F3", members: [nodes.B.id, D.id], ruleVersion: "r1", expiresAt: future(1.5) };
    await admin(D, "federation", doc); await admin(nodes.B, "federation", doc);
    expect((await admin(D, "offer", { requestId: "d1", resourceId: "bench", period: "2027-W03", amount: 1, to: nodes.B.id })).body.state).toBe("accepted");
    await new Promise((r) => setTimeout(r, 1700));
    expect((await admin(D, "offer", { requestId: "d2", resourceId: "bench", period: "2027-W04", amount: 1, to: nodes.B.id })).body.error).toBe("federation_expired");
    expect((await state(nodes.B)).received.find((c: any) => c.requestId === "d1").status).toBe("outstanding");
  });
});
