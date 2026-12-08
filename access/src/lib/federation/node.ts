/**
 * Phase 11 §3 — RSRS federation of independent local nodes (Book V §10; Book VII §3).
 *
 * Each node has its own Ed25519 identity, its own administrator token, its own append-only store
 * (a directory with an event log and a state snapshot), its own resource registry and its own rule
 * version. There is no central administrator: a federation agreement is active only when every member
 * node's own administrator has signed it; no node can write another node's registry or admit a member
 * alone. Book VII §3 rules applied here:
 *  - a commitment needs real, non-duplicated capacity; capacity is tracked per *physical* reference, so
 *    two differently named resources on the same instrument share it; a beneficiary refuses a second
 *    promise of the same physical slot from another pool ("cannot be promised independently by two
 *    federated pools against the same provider");
 *  - a missing acknowledgement blocks new commitments while existing obligations stay serviceable;
 *  - idempotent request identifiers and replay prevention protect the ledger, but do not prove that two
 *    names denote different physical resources;
 *  - the rule version applicable to a commitment is recorded at entry; a mismatch is refused;
 *  - a valid claim stays outstanding after a change of node until discharged or transferred to an
 *    accepted successor; exit and expiry stop new commitments, never existing ones.
 * Records are shared only within a recorded consent; a withdrawal purges the copies held by peers.
 * Loopback only: the server wrapper binds 127.0.0.1 and nothing here opens an external connection.
 */
import { createHash, generateKeyPairSync, randomUUID, sign as edSign, verify as edVerify } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

export type MsgType = "hello" | "fed_sign" | "offer" | "accept" | "decline" | "reallocate" | "reallocate_ack" | "share" | "withdraw_share" | "share_purged" | "exit" | "successor" | "succession_accept" | "ack";
export type Envelope = { from: string; to: string; type: MsgType; body: Record<string, unknown>; nonce: string; at: string; sig: string };
export type Transport = (url: string, env: Envelope) => Promise<Envelope | null>;

type Peer = { publicKey: string; url: string; status: "active" | "unreachable" | "exited" | "superseded"; successor?: string };
type FedDoc = { id: string; members: string[]; ruleVersion: string; expiresAt: string };
type Commitment = { id: string; requestId: string; resourceId: string; physicalRef: string; period: string; amount: number; provider: string; beneficiary: string; ruleVersion: string; status: "outstanding" | "discharged"; obligorHistory: string[] };
type Offer = Omit<Commitment, "status" | "obligorHistory"> & { state: "pending" | "unacknowledged" | "accepted" | "declined"; reason?: string };
type SharedRecord = { id: string; content: string; consent: { scope: string; recipients: string[]; expiresAt: string; withdrawn: boolean }; sentTo: string[]; purgeAcks: string[] };

export type NodeState = {
  nodeId: string; label: string; publicKey: string; privateKey: string; adminTokenHash: string; ruleVersion: string;
  peers: Record<string, Peer>;
  federation: (FedDoc & { signatures: Record<string, string>; status: "pending" | "active" }) | null;
  resources: Record<string, { id: string; physicalRef: string; kind: string; capacity: number }>;
  commitments: Commitment[];     // as provider (obligor)
  received: Commitment[];        // as beneficiary
  offers: Offer[];
  operations: Record<string, { code: string; status: "local" | "moved_out" | "moved_in"; peer?: string }>;
  records: Record<string, SharedRecord>;
  held: Record<string, { from: string; content: string; scope: string }>; // copies held from peers
  nonces: string[];
  exited: boolean; supersededBy: string | null; successorOf: string | null; pendingSuccessionFrom: Record<string, Record<string, unknown>>;
};

export function canonical(v: unknown): string {
  const norm = (x: unknown): unknown => Array.isArray(x) ? x.map(norm) : x && typeof x === "object"
    ? Object.fromEntries(Object.keys(x as object).sort().map((k) => [k, norm((x as Record<string, unknown>)[k])])) : x === undefined ? null : x;
  return JSON.stringify(norm(v));
}
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const nodeIdOf = (publicKeyPem: string) => `N-${sha(publicKeyPem).slice(0, 16)}`;

export function signEnvelope(state: Pick<NodeState, "nodeId" | "privateKey">, to: string, type: MsgType, body: Record<string, unknown>): Envelope {
  const unsigned = { from: state.nodeId, to, type, body, nonce: randomUUID(), at: new Date().toISOString() };
  return { ...unsigned, sig: edSign(null, Buffer.from(canonical(unsigned)), state.privateKey).toString("base64") };
}
export function verifyEnvelope(env: Envelope, publicKey: string): boolean {
  const { sig, ...unsigned } = env;
  try { return edVerify(null, Buffer.from(canonical(unsigned)), publicKey, Buffer.from(sig, "base64")); } catch { return false; }
}
const signDoc = (state: NodeState, doc: unknown) => edSign(null, Buffer.from(canonical(doc)), state.privateKey).toString("base64");
const verifyDoc = (doc: unknown, sig: string, pk: string) => { try { return edVerify(null, Buffer.from(canonical(doc)), pk, Buffer.from(sig, "base64")); } catch { return false; } };

export class FederationError extends Error { constructor(public code: string, public status = 409) { super(code); } }

export class FederationNode {
  state: NodeState;
  constructor(public dir: string, public url: string, private transport: Transport, private now = () => new Date()) {
    mkdirSync(dir, { recursive: true });
    const snap = path.join(dir, "state.json");
    if (existsSync(snap)) this.state = JSON.parse(readFileSync(snap, "utf8"));
    else throw new FederationError("not_initialised", 500);
  }

  /** Creates a node directory with a fresh identity and administrator token hash. Returns the token once. */
  static init(dir: string, label: string, ruleVersion: string, adminToken: string) {
    mkdirSync(dir, { recursive: true });
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const pub = publicKey.export({ type: "spki", format: "pem" }).toString(), priv = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const s: NodeState = {
      nodeId: nodeIdOf(pub), label, publicKey: pub, privateKey: priv, adminTokenHash: sha(`cscs-fed-admin:${adminToken}`), ruleVersion,
      peers: {}, federation: null, resources: {}, commitments: [], received: [], offers: [], operations: {}, records: {}, held: {}, nonces: [],
      exited: false, supersededBy: null, successorOf: null, pendingSuccessionFrom: {},
    };
    writeFileSync(path.join(dir, "state.json"), JSON.stringify(s, null, 1), { mode: 0o600 });
    return s.nodeId;
  }

  checkAdmin(token: string | null | undefined) {
    if (!token || sha(`cscs-fed-admin:${token}`) !== this.state.adminTokenHash) throw new FederationError("not_this_nodes_admin", 403);
  }

  private save(event: Record<string, unknown>) {
    appendFileSync(path.join(this.dir, "events.jsonl"), JSON.stringify({ at: this.now().toISOString(), ...event }) + "\n");
    const tmp = path.join(this.dir, "state.json.tmp");
    writeFileSync(tmp, JSON.stringify(this.state, null, 1), { mode: 0o600 });
    renameSync(tmp, path.join(this.dir, "state.json"));
  }

  identity() { return { nodeId: this.state.nodeId, label: this.state.label, publicKey: this.state.publicKey, url: this.url, ruleVersion: this.state.ruleVersion }; }
  publicState() { const { privateKey: _p, adminTokenHash: _h, ...rest } = this.state; return rest; }

  private fedActive(): string | null {
    const f = this.state.federation;
    if (!f || f.status !== "active") return "federation_not_active";
    if (new Date(f.expiresAt) <= this.now()) return "federation_expired";
    return null;
  }
  private peerUsable(id: string): string | null {
    const p = this.state.peers[id];
    if (!p) return "unknown_peer";
    if (p.status === "exited") return "peer_exited";
    if (p.status === "superseded") return "peer_superseded";
    if (p.status === "unreachable") return "peer_unacknowledged";
    if (this.state.federation && !this.state.federation.members.includes(id)) return "peer_not_member";
    return null;
  }
  private selfUsable(): string | null {
    if (this.state.exited) return "node_exited";
    if (this.state.supersededBy) return "node_superseded";
    return null;
  }

  private async send(to: string, type: MsgType, body: Record<string, unknown>): Promise<Envelope | null> {
    const peer = this.state.peers[to];
    if (!peer) throw new FederationError("unknown_peer");
    const reply = await this.transport(peer.url, signEnvelope(this.state, to, type, body));
    if (!reply) { peer.status = peer.status === "active" ? "unreachable" : peer.status; this.save({ kind: "send_failed", to, type }); return null; }
    if (reply.from !== to || reply.to !== this.state.nodeId || !verifyEnvelope(reply, peer.publicKey)) { this.save({ kind: "bad_reply_signature", to, type }); throw new FederationError("bad_reply_signature"); }
    if (peer.status === "unreachable") peer.status = "active";
    return reply;
  }

  // ------------------------------------------------------------------ admin operations (this node only)

  /** Learns a peer's identity from its URL (loopback). Contact is not membership. */
  async addPeer(url: string, fetchIdentity: (url: string) => Promise<{ nodeId: string; publicKey: string } | null>) {
    const id = await fetchIdentity(url);
    if (!id || nodeIdOf(id.publicKey) !== id.nodeId) throw new FederationError("peer_identity_unverified");
    this.state.peers[id.nodeId] = { publicKey: id.publicKey, url, status: "active" };
    this.save({ kind: "peer_added", peer: id.nodeId });
    return id.nodeId;
  }

  /** Re-establishes contact with an unacknowledging peer. Nothing is committed by a ping. */
  async ping(id: string) {
    if (!this.state.peers[id]) throw new FederationError("unknown_peer");
    const r = await this.send(id, "hello", {});
    const reconciled = r ? await this.reconcile(id) : [];
    return { peer: id, reachable: !!r, status: this.state.peers[id].status, reconciled };
  }

  /**
   * After a communication cut, re-sends every unacknowledged offer to the peer with the same offer id. The
   * peer answers idempotently: an offer it had already accepted (the reply was lost) becomes a commitment
   * here too; one it refuses is declined and its reserved capacity is freed. Both sides then agree.
   */
  async reconcile(id: string) {
    const out: { requestId: string; state: string }[] = [];
    for (const offer of this.state.offers.filter((o) => o.beneficiary === id && o.state === "unacknowledged")) {
      const reply = await this.send(id, "offer", { offer });
      if (!reply) break;
      if (reply.type === "accept" && reply.body.offerId === offer.id) {
        offer.state = "accepted";
        if (!this.state.commitments.some((c) => c.id === offer.id)) this.state.commitments.push({ ...offer, status: "outstanding", obligorHistory: [this.state.nodeId] } as Commitment);
      } else { offer.state = "declined"; offer.reason = String(reply.body.reason ?? "declined"); }
      this.save({ kind: "offer_reconciled", requestId: offer.requestId, state: offer.state });
      out.push({ requestId: offer.requestId, state: offer.state });
    }
    return out;
  }

  setRuleVersion(v: string) { this.state.ruleVersion = v; this.save({ kind: "rule_version", v }); }

  registerResource(r: { id: string; physicalRef: string; kind: string; capacity: number }) {
    if (r.capacity <= 0) throw new FederationError("capacity_must_be_positive", 422);
    this.state.resources[r.id] = r;
    this.save({ kind: "resource", id: r.id, physicalRef: r.physicalRef });
  }
  addOperation(code: string) { this.state.operations[code] = { code, status: "local" }; this.save({ kind: "operation", code }); }

  /** Signs a federation agreement with this node's own key and sends the signature to the other members. */
  async signFederation(doc: FedDoc) {
    const d = { ...doc, members: [...doc.members].sort() };
    if (!d.members.includes(this.state.nodeId)) throw new FederationError("not_a_member", 422);
    if (d.ruleVersion !== this.state.ruleVersion) throw new FederationError("rule_mismatch");
    if (new Date(d.expiresAt) <= this.now()) throw new FederationError("already_expired", 422);
    for (const m of d.members) if (m !== this.state.nodeId && !this.state.peers[m]) throw new FederationError("unknown_member");
    const cur = this.state.federation;
    if (!cur || cur.id !== d.id) this.state.federation = { ...d, signatures: {}, status: "pending" };
    else if (canonical({ ...cur, signatures: undefined, status: undefined }) !== canonical({ ...d, signatures: undefined, status: undefined })) throw new FederationError("agreement_differs");
    const sig = signDoc(this.state, d);
    this.state.federation!.signatures[this.state.nodeId] = sig;
    this.activateIfComplete();
    this.save({ kind: "fed_signed", id: d.id });
    const results: Record<string, string> = {};
    for (const m of d.members) if (m !== this.state.nodeId) {
      const r = await this.send(m, "fed_sign", { doc: d, sig });
      results[m] = r ? String(r.body.result) : "unacknowledged";
    }
    return { status: this.state.federation!.status, results };
  }
  private activateIfComplete() {
    const f = this.state.federation;
    if (f && f.members.every((m) => f.signatures[m])) f.status = "active";
  }

  /** Commits capacity to a peer only after the peer's signed acceptance. */
  async offer(x: { requestId: string; resourceId: string; period: string; amount: number; to: string }) {
    const blocked = this.selfUsable() ?? this.fedActive() ?? this.peerUsable(x.to);
    if (blocked) throw new FederationError(blocked);
    const prior = this.state.commitments.find((c) => c.requestId === x.requestId) ?? this.state.offers.find((o) => o.requestId === x.requestId);
    if (prior && "state" in prior && prior.state === "unacknowledged" && !this.peerUsable(x.to)) { await this.reconcile(x.to); return { idempotent: true, ...prior }; }
    if (prior) return { idempotent: true, ...prior }; // same request id: same answer, no second commitment
    const r = this.state.resources[x.resourceId];
    if (!r) throw new FederationError("unknown_resource", 404);
    // Capacity per physical reference and period, across every resource name and every beneficiary.
    const cap = Math.min(...Object.values(this.state.resources).filter((q) => q.physicalRef === r.physicalRef).map((q) => q.capacity));
    const used = this.state.commitments.filter((c) => c.physicalRef === r.physicalRef && c.period === x.period && c.status === "outstanding").reduce((s, c) => s + c.amount, 0)
      // An unacknowledged offer may have been accepted by a peer whose reply was lost: its capacity stays reserved until reconciled.
      + this.state.offers.filter((o) => o.physicalRef === r.physicalRef && o.period === x.period && (o.state === "pending" || o.state === "unacknowledged")).reduce((s, o) => s + o.amount, 0);
    if (used + x.amount > cap) throw new FederationError("capacity_exceeded");
    const offer: Offer = { id: randomUUID(), requestId: x.requestId, resourceId: r.id, physicalRef: r.physicalRef, period: x.period, amount: x.amount, provider: this.state.nodeId, beneficiary: x.to, ruleVersion: this.state.ruleVersion, state: "pending" };
    this.state.offers.push(offer);
    this.save({ kind: "offer", requestId: x.requestId, to: x.to });
    const reply = await this.send(x.to, "offer", { offer });
    if (!reply) { offer.state = "unacknowledged"; this.save({ kind: "offer_unacknowledged", requestId: x.requestId }); return offer; }
    if (reply.type === "accept" && reply.body.offerId === offer.id) {
      offer.state = "accepted";
      this.state.commitments.push({ ...offer, status: "outstanding", obligorHistory: [this.state.nodeId] } as Commitment);
    } else { offer.state = "declined"; offer.reason = String(reply.body.reason ?? "declined"); }
    this.save({ kind: "offer_result", requestId: x.requestId, state: offer.state, reason: offer.reason });
    return offer;
  }

  discharge(commitmentId: string) {
    const c = this.state.commitments.find((x) => x.id === commitmentId);
    if (!c) throw new FederationError("unknown_commitment", 404);
    c.status = "discharged";
    this.save({ kind: "discharged", id: c.id });
    return c;
  }

  async reallocate(code: string, to: string) {
    const blocked = this.selfUsable() ?? this.fedActive() ?? this.peerUsable(to);
    if (blocked) throw new FederationError(blocked);
    const op = this.state.operations[code];
    if (!op || op.status === "moved_out") throw new FederationError("operation_not_here", 404);
    const reply = await this.send(to, "reallocate", { code, ruleVersion: this.state.ruleVersion });
    if (!reply) return { code, state: "unacknowledged" };
    if (reply.type !== "reallocate_ack") return { code, state: "declined", reason: reply.body.reason };
    op.status = "moved_out"; op.peer = to;
    this.save({ kind: "reallocated_out", code, to });
    return { code, state: "moved" };
  }

  createRecord(r: { id: string; content: string; scope: string; recipients: string[]; expiresAt: string }) {
    this.state.records[r.id] = { id: r.id, content: r.content, consent: { scope: r.scope, recipients: r.recipients, expiresAt: r.expiresAt, withdrawn: false }, sentTo: [], purgeAcks: [] };
    this.save({ kind: "record", id: r.id, recipients: r.recipients });
  }

  async share(recordId: string, to: string) {
    const rec = this.state.records[recordId];
    if (!rec) throw new FederationError("unknown_record", 404);
    if (rec.consent.withdrawn) throw new FederationError("consent_withdrawn");
    if (new Date(rec.consent.expiresAt) <= this.now()) throw new FederationError("consent_expired");
    if (!rec.consent.recipients.includes(to)) throw new FederationError("no_consent_for_recipient", 403); // never sent
    const blocked = this.fedActive() ?? this.peerUsable(to);
    if (blocked) throw new FederationError(blocked);
    const reply = await this.send(to, "share", { recordId, content: rec.content, scope: rec.consent.scope });
    if (!reply) return { recordId, state: "unacknowledged" };
    if (!rec.sentTo.includes(to)) rec.sentTo.push(to);
    this.save({ kind: "shared", recordId, to });
    return { recordId, state: "shared" };
  }

  /** Withdraws consent and asks every holder to purge; holders that cannot be reached are listed, not hidden. */
  async withdrawShare(recordId: string) {
    const rec = this.state.records[recordId];
    if (!rec) throw new FederationError("unknown_record", 404);
    rec.consent.withdrawn = true;
    this.save({ kind: "consent_withdrawn", recordId });
    const unacknowledged: string[] = [];
    for (const to of rec.sentTo) {
      const reply = await this.send(to, "withdraw_share", { recordId }).catch(() => null);
      if (reply?.type === "share_purged") { if (!rec.purgeAcks.includes(to)) rec.purgeAcks.push(to); } else unacknowledged.push(to);
    }
    this.save({ kind: "purge_round", recordId, acks: rec.purgeAcks, unacknowledged });
    return { recordId, purged: rec.purgeAcks, unacknowledged };
  }

  /** Leaves the federation. Outstanding commitments remain owed (run-off); new ones stop. */
  async exit() {
    this.state.exited = true;
    this.save({ kind: "exit" });
    const told: Record<string, boolean> = {};
    for (const id of Object.keys(this.state.peers)) told[id] = !!(await this.send(id, "exit", { outstanding: this.state.commitments.filter((c) => c.status === "outstanding").map((c) => c.id) }).catch(() => null));
    return { exited: true, outstanding: this.state.commitments.filter((c) => c.status === "outstanding").length, told };
  }

  /** Old node: names a successor and hands over its outstanding obligations. Needs the successor's acceptance. */
  async declareSuccessor(successor: string) {
    if (!this.state.peers[successor]) throw new FederationError("unknown_peer");
    const handover = { old: this.state.nodeId, successor, outstanding: this.state.commitments.filter((c) => c.status === "outstanding"), ruleVersion: this.state.ruleVersion, records: Object.keys(this.state.records) };
    const sig = signDoc(this.state, handover);
    const r = await this.send(successor, "successor", { handover, sig });
    if (!r) throw new FederationError("successor_unreachable");
    this.save({ kind: "successor_declared", successor });
    return { handover: handover.outstanding.length, state: "awaiting_successor_acceptance" };
  }

  /** Successor: accepts, takes the obligations, and tells every peer with both signatures. */
  async acceptSuccession(oldNode: string) {
    const pending = this.state.pendingSuccessionFrom[oldNode] as { handover: { old: string; successor: string; outstanding: Commitment[]; ruleVersion: string }; sig: string } | undefined;
    if (!pending) throw new FederationError("no_pending_succession", 404);
    if (pending.handover.ruleVersion !== this.state.ruleVersion) throw new FederationError("rule_mismatch");
    const acceptSig = signDoc(this.state, pending.handover);
    for (const c of pending.handover.outstanding) this.state.commitments.push({ ...c, provider: this.state.nodeId, obligorHistory: [...c.obligorHistory, this.state.nodeId] });
    this.state.successorOf = oldNode;
    delete this.state.pendingSuccessionFrom[oldNode];
    if (this.state.federation) {
      this.state.federation.members = this.state.federation.members.map((m) => (m === oldNode ? this.state.nodeId : m)).sort();
    }
    this.save({ kind: "succession_accepted", from: oldNode, obligations: pending.handover.outstanding.length });
    const told: Record<string, string> = {};
    for (const id of Object.keys(this.state.peers)) {
      const r = await this.send(id, "succession_accept", { handover: pending.handover, oldSig: pending.sig, newSig: acceptSig }).catch(() => null);
      told[id] = r ? String(r.body.result ?? r.type) : "unacknowledged";
    }
    return { obligations: pending.handover.outstanding.length, told };
  }

  // ------------------------------------------------------------------ inbound

  async receive(env: Envelope): Promise<Envelope> {
    const reply = (type: MsgType, body: Record<string, unknown>) => signEnvelope(this.state, env.from, type, body);
    if (env.to !== this.state.nodeId) throw new FederationError("wrong_recipient", 400);
    const peer = this.state.peers[env.from];
    if (!peer) throw new FederationError("unknown_peer", 403);
    if (!verifyEnvelope(env, peer.publicKey)) { this.save({ kind: "bad_signature", from: env.from, type: env.type }); throw new FederationError("bad_signature", 401); }
    if (this.state.nonces.includes(env.nonce)) throw new FederationError("replay", 409);
    this.state.nonces.push(env.nonce);
    if (this.state.nonces.length > 10_000) this.state.nonces = this.state.nonces.slice(-5_000);
    if (peer.status === "unreachable") peer.status = "active";
    const b = env.body;
    switch (env.type) {
      case "hello": return reply("ack", {});
      case "fed_sign": {
        const doc = b.doc as FedDoc;
        if (doc.ruleVersion !== this.state.ruleVersion) { this.save({ kind: "fed_rule_mismatch", from: env.from }); return reply("ack", { result: "rule_mismatch" }); }
        if (!verifyDoc(doc, String(b.sig), peer.publicKey)) return reply("ack", { result: "bad_signature" });
        const cur = this.state.federation;
        if (!cur || cur.id !== doc.id) this.state.federation = { ...doc, signatures: {}, status: "pending" };
        else if (canonical({ id: cur.id, members: cur.members, ruleVersion: cur.ruleVersion, expiresAt: cur.expiresAt }) !== canonical(doc)) return reply("ack", { result: "agreement_differs" });
        this.state.federation!.signatures[env.from] = String(b.sig);
        this.activateIfComplete();
        this.save({ kind: "fed_sig_received", from: env.from, status: this.state.federation!.status });
        return reply("ack", { result: "recorded", status: this.state.federation!.status });
      }
      case "offer": {
        const o = b.offer as Offer;
        const no = (reason: string) => { this.save({ kind: "offer_declined", from: env.from, reason }); return reply("decline", { offerId: o.id, reason }); };
        // Already accepted (the reply was lost): the same answer again, whatever has happened since.
        if (this.state.received.some((c) => c.id === o.id && c.provider === env.from)) return reply("accept", { offerId: o.id, idempotent: true });
        const blocked = this.selfUsable() ?? this.fedActive() ?? this.peerUsable(env.from);
        if (blocked) return no(blocked);
        if (o.ruleVersion !== this.state.ruleVersion || this.state.federation?.ruleVersion !== o.ruleVersion) return no("rule_mismatch");
        if (o.beneficiary !== this.state.nodeId || o.provider !== env.from) return no("misaddressed");
        // The same physical slot already promised by another pool: refuse pending physical reconciliation.
        if (this.state.received.some((c) => c.physicalRef === o.physicalRef && c.period === o.period && c.provider !== env.from && c.status === "outstanding")) return no("duplicate_physical_commitment");
        if (this.state.received.some((c) => c.requestId === o.requestId && c.provider === env.from)) return reply("accept", { offerId: o.id, idempotent: true });
        this.state.received.push({ ...o, status: "outstanding", obligorHistory: [env.from] } as Commitment);
        this.save({ kind: "offer_accepted", from: env.from, requestId: o.requestId });
        return reply("accept", { offerId: o.id });
      }
      case "reallocate": {
        const blocked = this.selfUsable() ?? this.fedActive() ?? this.peerUsable(env.from);
        if (blocked) return reply("decline", { reason: blocked });
        if (b.ruleVersion !== this.state.ruleVersion) return reply("decline", { reason: "rule_mismatch" });
        this.state.operations[String(b.code)] = { code: String(b.code), status: "moved_in", peer: env.from };
        this.save({ kind: "reallocated_in", code: b.code, from: env.from });
        return reply("reallocate_ack", { code: b.code });
      }
      case "share": {
        this.state.held[String(b.recordId)] = { from: env.from, content: String(b.content), scope: String(b.scope) };
        this.save({ kind: "share_held", recordId: b.recordId, from: env.from });
        return reply("ack", {});
      }
      case "withdraw_share": {
        const h = this.state.held[String(b.recordId)];
        if (h && h.from === env.from) delete this.state.held[String(b.recordId)];
        this.save({ kind: "share_purged", recordId: b.recordId, from: env.from });
        return reply("share_purged", { recordId: b.recordId });
      }
      case "exit": {
        peer.status = "exited";
        this.save({ kind: "peer_exited", peer: env.from, outstanding: b.outstanding });
        return reply("ack", {});
      }
      case "successor": {
        const h = b.handover as { old: string };
        if (h.old !== env.from || !verifyDoc(b.handover, String(b.sig), peer.publicKey)) return reply("ack", { result: "bad_signature" });
        this.state.pendingSuccessionFrom[env.from] = b;
        this.save({ kind: "succession_pending", from: env.from });
        return reply("ack", { result: "pending_acceptance" });
      }
      case "succession_accept": {
        const h = b.handover as { old: string; successor: string; ruleVersion: string };
        const oldPeer = this.state.peers[h.old];
        if (h.successor !== env.from || !oldPeer) return reply("ack", { result: "unknown_old_node" });
        if (!verifyDoc(h, String(b.oldSig), oldPeer.publicKey) || !verifyDoc(h, String(b.newSig), peer.publicKey)) return reply("ack", { result: "bad_signature" });
        if (h.ruleVersion !== this.state.ruleVersion) return reply("ack", { result: "rule_mismatch" });
        oldPeer.status = "superseded"; oldPeer.successor = env.from;
        for (const c of this.state.received) if (c.provider === h.old && c.status === "outstanding") { c.provider = env.from; c.obligorHistory.push(env.from); }
        if (this.state.federation) this.state.federation.members = this.state.federation.members.map((m) => (m === h.old ? env.from : m)).sort();
        this.save({ kind: "peer_succeeded", old: h.old, successor: env.from });
        return reply("ack", { result: "recorded" });
      }
      default:
        return reply("ack", { result: "ignored" });
    }
  }

  /** Called on the old node once its successor is recorded by peers: it stops new commitments. */
  markSuperseded(successor: string) { this.state.supersededBy = successor; this.save({ kind: "superseded", successor }); }
}
