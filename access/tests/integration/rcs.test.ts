import { beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { call, loginCookie, makeUser, q, q1 } from "./helpers";
import { tx } from "@/lib/db";
import { insertFoundingRule } from "@/lib/rcs/governance";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Works from "@/app/api/v1/rcs/works/route";
import * as WorkOne from "@/app/api/v1/rcs/works/[id]/route";
import * as Versions from "@/app/api/v1/rcs/works/[id]/versions/route";
import * as CheckHash from "@/app/api/v1/rcs/works/[id]/check-hash/route";
import * as Contribs from "@/app/api/v1/rcs/works/[id]/contributions/route";
import * as ContribOne from "@/app/api/v1/rcs/contributions/[id]/route";
import * as AiUsage from "@/app/api/v1/rcs/works/[id]/ai-usage/route";
import * as Relations from "@/app/api/v1/rcs/works/[id]/relations/route";
import * as Evidence from "@/app/api/v1/rcs/works/[id]/evidence/route";
import * as EvWithdraw from "@/app/api/v1/rcs/evidence/[id]/withdraw/route";
import * as Ledger from "@/app/api/v1/rcs/ledger/verify/route";
import * as Entities from "@/app/api/v1/rcs/entities/route";
import * as Graph from "@/app/api/v1/rcs/graph/route";
import * as Requests from "@/app/api/v1/rcs/requests/route";
import * as Verify from "@/app/api/v1/rcs/requests/[id]/verifications/route";
import * as Respond from "@/app/api/v1/rcs/requests/[id]/respond/route";
import * as VerOne from "@/app/api/v1/rcs/verifications/[id]/route";
import * as Objections from "@/app/api/v1/rcs/verifications/[id]/objections/route";
import * as ResolveObj from "@/app/api/v1/rcs/objections/[id]/resolve/route";
import * as Credit from "@/app/api/v1/rcs/credit/[handle]/route";
import * as Disputes from "@/app/api/v1/rcs/credit/disputes/route";
import * as Rules from "@/app/api/v1/rcs/rules/route";
import * as Proposals from "@/app/api/v1/rcs/proposals/route";
import * as ProposalOne from "@/app/api/v1/rcs/proposals/[id]/route";
import * as Comments from "@/app/api/v1/rcs/proposals/[id]/comments/route";
import * as Votes from "@/app/api/v1/rcs/proposals/[id]/votes/route";
import * as Appeals from "@/app/api/v1/rcs/proposals/[id]/appeals/route";
import * as ResolveAppeal from "@/app/api/v1/rcs/appeals/[id]/resolve/route";
import * as Export from "@/app/api/v1/rcs/me/export/route";
import * as Delete from "@/app/api/v1/rcs/me/delete/route";
import * as PublicWorks from "@/app/api/v1/rcs/public/works/route";

// Fictional researchers. Nothing here detects real misconduct or shows social effect.
const PW = "rcs-integration-password";
const ck: Record<string, string> = {};
const pid: Record<string, string> = {};
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function member(handle: string, affiliation: string | null, ageDays = 60) {
  const r = await callM(Signup, { body: { email: `${handle}@rcs.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation } });
  expect(r.status).toBe(201);
  pid[handle] = r.json.profileId;
  await q(`update rcs_profiles set created_at = now() - ($2 || ' days')::interval where id = $1`, [pid[handle], String(ageDays)]);
  const login = await callM(Login, { body: { email: `${handle}@rcs.test`, password: PW } });
  ck[handle] = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
}

type Opts = NonNullable<Parameters<typeof call>[1]>;
/** Picks the handler for the HTTP method from a route module. */
function callM(mod: Record<string, unknown>, opts: Opts = {}) {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
}
const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });

let paper = "", privateWork = "", fork = "";
const original = "Fictional manuscript: a theory of collective recourse, v1.";

beforeAll(async () => {
  await member("ada", "Independent");
  await member("ben", "Univ Alpha");
  await member("cai", "Univ Beta");
  await member("dee", null);
  await member("eve", "Univ Alpha");
  await member("fox", "Univ Gamma");
  await member("newbie", null, 1);
  await makeUser("ops@rcs.test", "platform_admin", null);
  ck.ops = await loginCookie(Login.POST, "ops@rcs.test");
  await tx((c) => insertFoundingRule(c, { code: "VER-1", title: "Two independent verifiers", body: "A claim is supported only with two independent verifiers from two groups.", expiresInDays: 365 }));
});

describe("access", () => {
  it("only RCS members can use RCS endpoints; the platform operator cannot", async () => {
    expect((await callM(Works)).status).toBe(401);
    expect((await as("ops", Works)).status).toBe(403);
  });
  it("rejects cross-site writes", async () => {
    expect((await as("ada", Works, { body: { kind: "paper", title: "x", visibility: "private" }, origin: "https://evil.example" })).status).toBe(403);
  });
  it("a handle and an email can be registered once", async () => {
    expect((await callM(Signup, { body: { email: "ada@rcs.test", password: PW, displayName: "x", handle: "ada2" } })).status).toBe(409);
  });
});

describe("research registry and hashes", () => {
  it("registers a work with a locally computed hash only", async () => {
    const r = await as("ada", Works, { body: { kind: "theory", title: "Collective recourse theory", visibility: "members", version: { sha256: sha(original), byteSize: original.length, fileName: "draft.pdf" } } });
    expect(r.status).toBe(201);
    paper = r.json.id;
    const v = await q1<{ hash_origin: string }>(`select hash_origin from rcs_work_versions where work_id = $1`, [paper]);
    expect(v!.hash_origin).toBe("client_local");
  });
  it("matches the original file and detects an altered one", async () => {
    const same = await as("ben", CheckHash, { params: { id: paper }, body: { sha256: sha(original) } });
    expect(same.json.match).toBe(true);
    expect(same.json.meaning).toMatch(/does not establish authorship or priority/);
    const altered = await as("ben", CheckHash, { params: { id: paper }, body: { sha256: sha(original + " ") } });
    expect(altered.json.match).toBe(false);
  });
  it("only the owner adds versions", async () => {
    expect((await as("ben", Versions, { params: { id: paper }, body: { sha256: sha("v2") } })).status).toBe(403);
    expect((await as("ada", Versions, { params: { id: paper }, body: { sha256: sha("v2") } })).status).toBe(201);
  });
  it("private works are invisible to others, with the same answer as a missing work", async () => {
    const r = await as("ada", Works, { body: { kind: "dataset", title: "Unpublished field notes", visibility: "private" } });
    privateWork = r.json.id;
    const other = await as("ben", WorkOne, { params: { id: privateWork } });
    const missing = await as("ben", WorkOne, { params: { id: "00000000-0000-0000-0000-000000000000" } });
    expect(other.status).toBe(404);
    expect(other.json).toEqual(missing.json);
    expect((await as("ben", CheckHash, { params: { id: privateWork }, body: { sha256: sha("x") } })).status).toBe(404);
    expect((await as("ben", Works)).json.works.map((w: { id: string }) => w.id)).not.toContain(privateWork);
    expect((await callM(PublicWorks)).json.works.map((w: { id: string }) => w.id)).not.toContain(privateWork);
  });
  it("public listing shows only public works, without a login", async () => {
    await as("ada", WorkOne, { method: "PATCH", params: { id: paper }, body: { visibility: "public", withdrawn: false } });
    const r = await callM(PublicWorks);
    expect(r.status).toBe(200);
    expect(r.json.works.map((w: { id: string }) => w.id)).toEqual([paper]);
    expect(r.res.headers.get("x-robots-tag")).toMatch(/noai/);
  });
});

describe("contributions and the graph", () => {
  let benContribution = "";
  it("records joint contributions; a contributor cannot confirm their own claim", async () => {
    const r = await as("ben", Contribs, { params: { id: paper }, body: { ctype: "experimental", description: "Ran the synthetic panel" } });
    expect(r.status).toBe(201);
    benContribution = r.json.id;
    expect((await as("ben", ContribOne, { params: { id: benContribution }, body: { action: "confirm" } })).json.error).toBe("self_confirmation");
    expect((await as("ada", ContribOne, { params: { id: benContribution }, body: { action: "confirm" } })).status).toBe(200);
  });
  it("non-owners may claim only their own contribution", async () => {
    expect((await as("cai", Contribs, { params: { id: paper }, body: { contributorHandle: "dee", ctype: "data", description: "x" } })).status).toBe(403);
  });
  it("an AI system is recorded as usage, not as a contributor", async () => {
    const e = await as("ada", Entities, { body: { kind: "ai_system", name: "Fictional LLM 9" } });
    expect((await as("ada", Contribs, { params: { id: paper }, body: { contributorEntityId: e.json.id, ctype: "conceptual", description: "x" } })).json.error).toBe("ai_is_usage_not_contribution");
    expect((await as("ada", AiUsage, { params: { id: paper }, body: { entityId: e.json.id, purpose: "Copy-editing", extent: "minor_assistance" } })).status).toBe(201);
  });
  it("distinguishes independent discovery and refutation from building on prior work", async () => {
    fork = (await as("cai", Works, { body: { kind: "theory", title: "Parallel theory of recourse", visibility: "members" } })).json.id;
    expect((await as("cai", Relations, { params: { id: fork }, body: { toWorkId: paper, relation: "independent_discovery", note: "Developed without access" } })).status).toBe(201);
    // Independent discovery is symmetric: the same pair cannot be recorded twice from the other side.
    expect((await as("ada", Relations, { params: { id: paper }, body: { toWorkId: fork, relation: "independent_discovery" } })).status).toBe(409);
    expect((await as("cai", Relations, { params: { id: fork }, body: { toWorkId: paper, relation: "refutes" } })).status).toBe(201);
  });
  it("graph separates contribution types, AI usage and relations, and hides private works", async () => {
    const g = await as("ben", Graph);
    const kinds = new Set(g.json.edges.map((e: { kind: string }) => e.kind));
    expect(kinds).toEqual(new Set(["owner", "contribution", "ai_usage", "relation"]));
    expect(g.json.nodes.some((n: { id: string }) => n.id === `w:${privateWork}`)).toBe(false);
  });
});

describe("evidence vault and tamper detection", () => {
  let ev = "";
  it("keeps evidence classes and server vs. independent time apart", async () => {
    const r = await as("ada", Evidence, { params: { id: paper }, body: { evidenceClass: "original", kind: "timestamp_proof", description: "RFC 3161 token for draft v1", sha256: sha(original), acquisitionPath: "Issued by a fictional TSA", tsAuthority: "Fictional TSA", tsValue: "2026-11-01T00:00:00Z", tsToken: "MIIB...", visibility: "members" } });
    expect(r.status).toBe(201);
    ev = r.json.id;
    const row = await q1<{ recorded_at: Date; ts_value: Date; ts_checked: boolean }>(`select recorded_at, ts_value, ts_checked from rcs_evidence where id = $1`, [ev]);
    expect(row!.ts_checked).toBe(false);
    expect(row!.ts_value.toISOString()).not.toBe(row!.recorded_at.toISOString());
    await as("ben", Evidence, { params: { id: paper }, body: { evidenceClass: "ai_inference", kind: "citation", description: "A model suggested a similarity", acquisitionPath: "Model output", visibility: "members" } });
    const d = await as("ben", WorkOne, { params: { id: paper } });
    expect(d.json.evidence.map((e: { evidence_class: string }) => e.evidence_class)).toEqual(["original", "ai_inference"]);
  });
  it("evidence cannot be edited through the database API", async () => {
    await expect(q(`update rcs_evidence set description = 'changed' where id = $1`, [ev])).rejects.toThrow(/append-only/);
    await expect(q(`delete from rcs_ledger where seq = 1`)).rejects.toThrow(/append-only/);
  });
  it("detects a modification made by bypassing the guard", async () => {
    expect((await as("ada", Ledger)).json.mismatches).toEqual([]);
    await q(`alter table rcs_evidence disable trigger rcs_evidence_guard`);
    await q(`update rcs_evidence set description = 'RFC 3161 token for draft v0' where id = $1`, [ev]);
    await q(`alter table rcs_evidence enable trigger rcs_evidence_guard`);
    const rep = await as("ada", Ledger);
    expect(rep.json.chainIntact).toBe(true);
    expect(rep.json.mismatches).toEqual([{ type: "evidence", id: ev, reason: "content_changed" }]);
    const credit = await as("ada", Credit, { params: { handle: "ada" } });
    expect(credit.json.dimensions.find((d: { dimension: string }) => d.dimension === "evidence_integrity").state).toBe("integrity_issue");
    // Restore for the remaining tests.
    await q(`alter table rcs_evidence disable trigger rcs_evidence_guard`);
    await q(`update rcs_evidence set description = 'RFC 3161 token for draft v1' where id = $1`, [ev]);
    await q(`alter table rcs_evidence enable trigger rcs_evidence_guard`);
  });
  it("detects a broken chain", async () => {
    await q(`alter table rcs_ledger disable trigger rcs_ledger_guard`);
    const first = await q1<{ seq: string; content_hash: string }>(`select seq, content_hash from rcs_ledger order by seq limit 1`);
    await q(`update rcs_ledger set content_hash = $2 where seq = $1`, [first!.seq, "f".repeat(64)]);
    expect((await as("ada", Ledger)).json.chainIntact).toBe(false);
    await q(`update rcs_ledger set content_hash = $2 where seq = $1`, [first!.seq, first!.content_hash]);
    await q(`alter table rcs_ledger enable trigger rcs_ledger_guard`);
    expect((await as("ada", Ledger)).json.chainIntact).toBe(true);
  });
  it("withdrawal is recorded without erasing the evidence", async () => {
    expect((await as("ben", EvWithdraw, { params: { id: ev }, body: { reason: "not mine" } })).status).toBe(404);
    expect((await as("ada", EvWithdraw, { params: { id: ev }, body: { reason: "superseded" } })).status).toBe(200);
    expect((await as("ada", Ledger)).json.mismatches).toEqual([]);
  });
});

describe("collective verification", () => {
  let req = "";
  it("counts only independent verifiers and resists mutual rating", async () => {
    req = (await as("ada", Requests, { body: { workId: paper, targetType: "work", targetId: paper, kind: "reproduction", question: "Does the synthetic panel reproduce?" } })).json.id;
    // The requester/owner and a contributor are not independent.
    expect((await as("ada", Verify, { params: { id: req }, body: { outcome: "supports", method: "self check", coiDeclared: false } })).json.independenceIssues).toContain("owner");
    expect((await as("ben", Verify, { params: { id: req }, body: { outcome: "supports", method: "re-ran", coiDeclared: false } })).json.independenceIssues).toContain("contributor");
    // A brand-new account does not count yet.
    expect((await as("newbie", Verify, { params: { id: req }, body: { outcome: "supports", method: "re-ran", coiDeclared: false } })).json.independenceIssues).toEqual(["new_account"]);
    // A declared conflict is kept but not counted.
    expect((await as("eve", Verify, { params: { id: req }, body: { outcome: "supports", method: "re-ran", coiDeclared: true, coiStatement: "Same lab as a contributor" } })).json.independent).toBe(false);
    const one = await as("cai", Verify, { params: { id: req }, body: { outcome: "supports", method: "Re-ran from the archived seed", coiDeclared: false } });
    expect(one.json.independent).toBe(true);
    let s = (await as("ada", Requests)).json.requests.find((r: { id: string }) => r.id === req).summary;
    expect(s.state).toBe("single_verifier_only");
    expect((await as("dee", Verify, { params: { id: req }, body: { outcome: "supports", method: "Independent re-implementation", coiDeclared: false } })).json.independent).toBe(true);
    s = (await as("ada", Requests)).json.requests.find((r: { id: string }) => r.id === req).summary;
    expect(s.state).toBe("supported");
    expect(s.nonIndependent).toBe(4);
  });
  it("flags reciprocal verification", async () => {
    // cai verified ada's work; ada now verifies cai's work: not independent.
    const r2 = (await as("cai", Requests, { body: { workId: fork, targetType: "work", targetId: fork, kind: "reproduction", question: "Reproduce?" } })).json.id;
    expect((await as("ada", Verify, { params: { id: r2 }, body: { outcome: "supports", method: "ok", coiDeclared: false } })).json.independenceIssues).toContain("reciprocal");
  });
  it("a verifier corrects or withdraws their own result; the old one stays on record", async () => {
    const mine = (await as("ada", Requests)).json.requests.find((r: { id: string }) => r.id === req).verifications.find((v: { verifier_handle: string }) => v.verifier_handle === "dee");
    const corr = await as("dee", Verify, { params: { id: req }, body: { outcome: "inconclusive", method: "Found a seed mismatch", coiDeclared: false, correctsId: mine.id } });
    expect(corr.status).toBe(201);
    expect((await q1<{ status: string }>(`select status from rcs_verifications where id = $1`, [mine.id]))!.status).toBe("corrected");
    expect((await as("dee", VerOne, { params: { id: corr.json.id }, body: { action: "withdraw", reason: "recusal" } })).status).toBe(200);
  });
  it("objections are decided by a third member and exclude, not delete", async () => {
    const vs = (await as("ada", Requests)).json.requests.find((r: { id: string }) => r.id === req).verifications;
    const caiV = vs.find((v: { verifier_handle: string }) => v.verifier_handle === "cai");
    const o = await as("fox", Objections, { params: { id: caiV.id }, body: { grounds: "Used the wrong dataset" } });
    expect((await as("cai", ResolveObj, { params: { id: o.json.id }, body: { decision: "dismissed", resolution: "no" } })).json.error).toBe("resolver_not_independent");
    expect((await as("ada", ResolveObj, { params: { id: o.json.id }, body: { decision: "dismissed", resolution: "no" } })).json.error).toBe("resolver_not_independent");
    expect((await as("eve", ResolveObj, { params: { id: o.json.id }, body: { decision: "upheld", resolution: "Dataset mismatch confirmed" } })).status).toBe(200);
    expect((await q1<{ status: string }>(`select status from rcs_verifications where id = $1`, [caiV.id]))!.status).toBe("excluded");
  });
  it("a false claim can be answered with counterevidence and an owner response", async () => {
    const r = await as("fox", Requests, { body: { workId: paper, targetType: "work", targetId: paper, kind: "counterevidence", question: "This theory appeared earlier elsewhere (fictional allegation)" } });
    expect((await as("fox", Respond, { params: { id: r.json.id }, body: { response: "x" } })).status).toBe(404);
    expect((await as("ada", Respond, { params: { id: r.json.id }, body: { response: "The cited text post-dates the registered hash; see evidence." } })).status).toBe(200);
  });
});

describe("credit states", () => {
  it("are separate states with basis, time and validity, never a number", async () => {
    const r = await as("ada", Credit, { params: { handle: "ada" } });
    expect(r.json.dimensions).toHaveLength(7);
    for (const d of r.json.dimensions) {
      expect(Object.keys(d).sort()).toEqual(["basis", "dimension", "dispute", "measuredAt", "missing", "scale", "state", "subject", "validUntil"]);
      expect(typeof d.state).toBe("string");
    }
    // Phase 1 asserted "not_measured" here. Phase 2 implements Research Opportunity Preservation, so a
    // member with no participation is now "not_assessed" (intended change, see docs/RCS.md regression audit).
    expect(r.json.dimensions.find((d: { dimension: string }) => d.dimension === "opportunity_access").state).toBe("not_assessed");
  });
  it("others see states and dates but not record labels", async () => {
    const r = await as("ben", Credit, { params: { handle: "ada" } });
    expect(r.json.dimensions.flatMap((d: { basis: { label: string }[] }) => d.basis.map((b) => b.label)).every((l: string) => l === "")).toBe(true);
  });
  it("a state expires while the contribution itself is kept", async () => {
    await q(`update rcs_contributions set confirmed_at = now() - interval '4 years' where contributor_profile_id = $1`, [pid.ben]);
    const r = await as("ben", Credit, { params: { handle: "ben" } });
    expect(r.json.dimensions.find((d: { dimension: string }) => d.dimension === "contribution_verification").state).toBe("expired");
    const kept = await q1<{ status: string }>(`select status from rcs_contributions where contributor_profile_id = $1`, [pid.ben]);
    expect(kept!.status).toBe("confirmed");
  });
  it("a low or expired state never blocks participation", async () => {
    const r = await as("ben", Works, { body: { kind: "paper", title: "Still allowed", visibility: "private" } });
    expect(r.status).toBe(201);
  });
  it("a researcher can dispute how a dimension describes them", async () => {
    expect((await as("ben", Disputes, { body: { dimension: "contribution_verification", grounds: "Confirmed again offline" } })).status).toBe(201);
    const r = await as("ben", Credit, { params: { handle: "ben" } });
    expect(r.json.dimensions.find((d: { dimension: string }) => d.dimension === "contribution_verification").dispute.status).toBe("open");
  });
});

describe("rule governance", () => {
  let prop = "";
  it("rules are public", async () => {
    const r = await callM(Rules);
    expect(r.json.rules[0].code).toBe("VER-1");
  });
  it("a proposal needs a reason and an impact assessment", async () => {
    expect((await as("ben", Proposals, { body: { kind: "amend", targetCode: "VER-1", title: "t", proposedBody: "b", reason: "r", impactAssessment: "" } })).status).toBe(400);
    const r = await as("ben", Proposals, { body: { kind: "amend", targetCode: "VER-1", title: "Three verifiers", proposedBody: "Three independent verifiers from two groups.", reason: "Fewer false positives", impactAssessment: "Slower verification for small fields" } });
    expect(r.status).toBe(201);
    prop = r.json.id;
  });
  it("cannot be tallied before deliberation ends, even if unanimous", async () => {
    for (const m of ["ben", "cai", "dee", "fox"]) await as(m, Votes, { params: { id: prop }, body: { choice: "yes" } });
    expect((await as("ben", ProposalOne, { params: { id: prop }, body: { action: "tally" } })).json.error).toBe("window_open");
  });
  it("an unanswered objection blocks it; the proposer cannot answer their own objection", async () => {
    const o = await as("ada", Comments, { params: { id: prop }, body: { kind: "objection", body: "Small fields will be locked out" } });
    await as("ada", Comments, { params: { id: prop }, body: { kind: "minority_opinion", body: "Keep two verifiers" } });
    await q(`update rcs_proposals set deliberation_ends_at = now() - interval '1 minute' where id = $1`, [prop]);
    const first = await as("dee", ProposalOne, { params: { id: prop }, body: { action: "tally" } });
    expect(first.json.status).toBe("rejected");
    expect(first.json.checks.find((c: { check: string }) => c.check === "objections_answered").passed).toBe(false);
    // An appeal by a member, decided by someone other than appellant and proposer, reopens it.
    const ap = await as("ben", Appeals, { params: { id: prop }, body: { grounds: "The objection was answered in the meeting notes" } });
    expect((await as("ben", ResolveAppeal, { params: { id: ap.json.id }, body: { decision: "upheld", resolution: "x" } })).json.error).toBe("resolver_not_independent");
    expect((await as("fox", ResolveAppeal, { params: { id: ap.json.id }, body: { decision: "upheld", resolution: "Reopened for a recorded response" } })).status).toBe(200);
    expect((await as("ada", Comments, { params: { id: prop }, body: { kind: "response", body: "self", respondsTo: o.json.id } })).json.error).toBe("cannot_answer_own_objection");
    await as("ben", Comments, { params: { id: prop }, body: { kind: "response", body: "Small fields can request a waiver", respondsTo: o.json.id } });
  });
  it("passes to a time-limited trial, then needs confirmation", async () => {
    await q(`update rcs_proposals set deliberation_ends_at = now() - interval '1 minute' where id = $1`, [prop]);
    const t = await as("dee", ProposalOne, { params: { id: prop }, body: { action: "tally" } });
    expect(t.json.status).toBe("trial");
    const rules = (await callM(Rules)).json.rules[0];
    expect(rules.current.status).toBe("trial");
    expect(rules.current.expires_at).toBeTruthy();
    // Confirmation round with too few voters reverts the trial.
    await as("ben", Votes, { params: { id: prop }, body: { choice: "yes" } });
    await q(`update rcs_proposals set trial_until = now() - interval '1 minute' where id = $1`, [prop]);
    const c = await as("dee", ProposalOne, { params: { id: prop }, body: { action: "tally" } });
    expect(c.json.status).toBe("reverted");
    const after = (await callM(Rules)).json.rules[0];
    expect(after.current.version).toBe(1);
    expect(after.current.status).toBe("active");
  });
  it("no role can change a rule directly; there is no such endpoint", async () => {
    expect((await as("ops", Proposals, { body: { kind: "retire", targetCode: "VER-1", title: "x", reason: "r", impactAssessment: "i" } })).status).toBe(403);
  });
});

describe("privacy: export and deletion", () => {
  it("exports JSON and CSV", async () => {
    const j = await as("cai", Export, { path: "/api/v1/rcs/me/export" });
    expect(j.json.works.length).toBeGreaterThan(0);
    const c = await callM(Export, { cookie: ck.cai, path: "/api/v1/rcs/me/export?format=csv" });
    expect(c.res.headers.get("content-type")).toMatch(/text\/csv/);
  });
  it("deletes the account and personal data, keeps the ledger verifiable", async () => {
    const before = await q1<{ n: number }>(`select count(*)::int n from rcs_works where owner_id = $1`, [pid.ada]);
    expect(before!.n).toBeGreaterThan(0);
    expect((await as("ada", Delete, { body: { confirm: "nope" } })).status).toBe(400);
    expect((await as("ada", Delete, { body: { confirm: "DELETE" } })).status).toBe(200);
    expect((await q1<{ n: number }>(`select count(*)::int n from rcs_works where owner_id = $1`, [pid.ada]))!.n).toBe(0);
    expect((await q1<{ n: number }>(`select count(*)::int n from rcs_evidence where owner_id = $1`, [pid.ada]))!.n).toBe(0);
    const p = await q1<{ handle: string | null; display_name: string; affiliation: string | null }>(`select handle, display_name, affiliation from rcs_profiles where id = $1`, [pid.ada]);
    expect(p).toEqual({ handle: null, display_name: "Deleted member", affiliation: null });
    expect(await q1(`select 1 from users where email = 'ada@rcs.test'`)).toBeNull();
    expect((await as("ada", Works)).status).toBe(401);
    const rep = await as("ben", Ledger);
    expect(rep.json.chainIntact).toBe(true);
    expect(rep.json.mismatches).toEqual([]);
  });
});
