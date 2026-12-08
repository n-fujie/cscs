import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { call, loginCookie, makeUser, q, q1 } from "./helpers";
import { verifyLedger } from "@/lib/rcs/ledger";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Onboarding from "@/app/api/v1/rcs/onboarding/route";
import * as Email from "@/app/api/v1/rcs/onboarding/email/route";
import * as Resend from "@/app/api/v1/rcs/onboarding/email/resend/route";
import * as Consent from "@/app/api/v1/rcs/onboarding/consent/route";
import * as Sessions from "@/app/api/v1/rcs/sessions/route";
import * as InviteOne from "@/app/api/v1/rcs/invitations/[id]/route";
import * as Checkpoints from "@/app/api/v1/rcs/ledger/checkpoints/route";
import * as CheckpointVerify from "@/app/api/v1/rcs/ledger/checkpoints/verify/route";
import * as Simulate from "@/app/api/v1/integration/simulate/route";
import * as Runs from "@/app/api/v1/integration/runs/route";
import * as RunOne from "@/app/api/v1/integration/runs/[id]/route";
import * as Invs from "@/app/api/v1/atlas/investigations/route";
import * as Actions from "@/app/api/v1/platform/admin-actions/route";
import * as Approve from "@/app/api/v1/platform/admin-actions/[id]/approve/route";
import * as Execute from "@/app/api/v1/platform/admin-actions/[id]/execute/route";
import { CONSENT_VERSION } from "@/lib/rcs/security";
import nextConfig from "../../next.config";

// Phase 9: integrated simulator, closed-beta security, two-person operator actions. Fictional members only.
const PW = "rcs-phase9-password";
const ck: Record<string, string> = {};
type Opts = NonNullable<Parameters<typeof call>[1]>;
const callM = (mod: Record<string, unknown>, opts: Opts = {}) => {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
};
const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });
async function member(handle: string) {
  expect((await callM(Signup, { body: { email: `${handle}@p9.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation: null } })).status).toBe(201);
  ck[handle] = await login(`${handle}@p9.test`, PW);
}
async function login(email: string, password: string) {
  const r = await callM(Login, { body: { email, password } });
  expect(r.status).toBe(200);
  return (r.res.headers.get("set-cookie") ?? "").split(";")[0];
}
const codeFor = async (email: string) => {
  const m = await q1<{ body: string }>(`select body from rcs_outbox where to_address = $1 and kind = 'verify_email' order by id desc limit 1`, [email]);
  return m!.body.split("\n").map((l) => l.trim()).find((l) => /^[A-Za-z0-9_-]{24,}$/.test(l))!;
};
const inv = (code: string) => ({ code, targetService: "S", technologyContrast: "T", task: "K", intervalLabel: "I", boundary: "B" });

beforeAll(async () => {
  for (const h of ["p9-a", "p9-b"]) await member(h);
});
afterEach(() => { delete process.env.RCS_BETA_GATES; });

describe("integrated simulator", () => {
  it("members only; bounded seeds", async () => {
    expect((await callM(Simulate)).status).toBe(401);
    expect((await as("p9-a", Simulate, { path: "/api/v1/integration/simulate?seeds=99" })).status).toBe(400);
  });
  it("runs and labels results synthetic", async () => {
    const r = await as("p9-a", Simulate, { path: "/api/v1/integration/simulate?seeds=2&sensitivity=0" });
    expect(r.status).toBe(200);
    expect(r.json.synthetic).toBe(true);
    expect(r.json.main.map((c: { condition: string }) => c.condition)).toEqual(["control", "staffOnly", "schedulerOnly", "resourceOnly", "cscs", "cscsDegraded"]);
    expect(r.json.ablation).toHaveLength(11);
  });
  it("a stored run replays identically and is on the ledger", async () => {
    const r = await as("p9-a", Runs, { body: { label: "baseline", seeds: 2 } });
    expect(r.status).toBe(201);
    expect((await as("p9-a", Runs, { body: { label: "x", seeds: 2, params: { n: 30, incumbents: 40 } } })).status).toBe(400);
    const one = await as("p9-b", RunOne, { params: { id: r.json.id } });
    expect(one.json.replay).toEqual({ sameModel: true, replayHash: r.json.resultHash, identical: true });
    expect((await as("p9-b", Runs)).json.runs).toHaveLength(1);
    expect((await as("p9-b", RunOne, { params: { id: "nope" } })).status).toBe(404);
  });
});

describe("closed beta: email, consent, gates", () => {
  it("onboarding state; a wrong code is refused; the outbox code confirms", async () => {
    const s = await as("p9-a", Onboarding);
    expect(s.json).toMatchObject({ emailVerified: false, consentCurrent: false, consentVersion: CONSENT_VERSION });
    expect((await as("p9-a", Email, { body: { token: "wrong-code-0000000" } })).json.error).toBe("token_invalid");
    expect((await as("p9-a", Email, { body: { token: await codeFor("p9-a@p9.test") } })).status).toBe(200);
    expect((await as("p9-a", Onboarding)).json.emailVerified).toBe(true);
    expect((await as("p9-a", Resend, { body: {} })).json.error).toBe("already_verified");
  });
  it("consent needs both required scopes; it can be withdrawn and given again", async () => {
    expect((await as("p9-a", Consent, { body: { version: CONSENT_VERSION, scopes: { records: true, verification: false } } })).status).toBe(400);
    expect((await as("p9-a", Consent, { body: { version: "old", scopes: { records: true, verification: true } } })).json.error).toBe("consent_version_changed");
    expect((await as("p9-a", Consent, { body: { version: CONSENT_VERSION, scopes: { records: true, verification: true } } })).status).toBe(201);
    expect((await as("p9-a", Onboarding)).json.consentCurrent).toBe(true);
    expect((await as("p9-a", Consent, { method: "DELETE", body: {} })).status).toBe(200);
    expect((await as("p9-a", Onboarding)).json.consentCurrent).toBe(false);
    expect((await as("p9-a", Consent, { body: { version: CONSENT_VERSION, scopes: { records: true, verification: true, research: false } } })).status).toBe(201);
  });
  it("with the gates on, only a confirmed and consenting member may write; leaving is never gated", async () => {
    process.env.RCS_BETA_GATES = "on";
    expect((await as("p9-b", Invs, { body: inv("QA-P9B") })).json.error).toBe("email_not_verified");
    expect((await as("p9-b", Onboarding)).status).toBe(200);
    expect((await as("p9-b", Consent, { method: "DELETE", body: {} })).status).toBe(200);
    expect((await as("p9-a", Invs, { body: inv("QA-P9A") })).status).toBe(201);
    delete process.env.RCS_BETA_GATES;
    expect((await as("p9-b", Invs, { body: inv("QA-P9B") })).status).toBe(201);
  });
  it("gates default on in production only", async () => {
    const { betaGatesOn } = await import("@/lib/rcs/security");
    const env = process.env as Record<string, string | undefined>;
    const prev = env.NODE_ENV;
    env.NODE_ENV = "production"; expect(betaGatesOn()).toBe(true);
    env.RCS_BETA_GATES = "off"; expect(betaGatesOn()).toBe(false);
    env.NODE_ENV = prev; delete env.RCS_BETA_GATES; expect(betaGatesOn()).toBe(false);
  });
});

describe("sessions, invitations, checkpoints", () => {
  it("a member lists and ends their other sessions", async () => {
    const second = await login("p9-b@p9.test", PW);
    const list = await as("p9-b", Sessions);
    expect(list.json.sessions.length).toBeGreaterThanOrEqual(2);
    expect(list.json.sessions.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
    const r = await as("p9-b", Sessions, { method: "DELETE", body: { id: "others" } });
    expect(r.json.ended).toBeGreaterThanOrEqual(1);
    expect((await callM(Onboarding, { cookie: second })).status).toBe(401);
    expect((await as("p9-b", Onboarding)).status).toBe(200);
  });
  it("the inviter withdraws an unused invitation once", async () => {
    const me = await q1<{ id: string }>(`select id from rcs_profiles where handle = 'p9-a'`);
    const i = await q1<{ id: string }>(`insert into rcs_invitations (code_hash, inviter_id, expires_at) values ('p9-test-hash', $1, now() + interval '7 days') returning id`, [me!.id]);
    expect((await as("p9-b", InviteOne, { method: "DELETE", params: { id: i!.id }, body: {} })).status).toBe(404);
    expect((await as("p9-a", InviteOne, { method: "DELETE", params: { id: i!.id }, body: {} })).status).toBe(200);
    expect((await as("p9-a", InviteOne, { method: "DELETE", params: { id: i!.id }, body: {} })).status).toBe(404);
  });
  it("a checkpoint verifies, and a tampered one does not", async () => {
    const cp = await as("p9-a", Checkpoints, { body: {} });
    expect(cp.status).toBe(201);
    const body = { seq: cp.json.seq, headHash: cp.json.headHash, entries: cp.json.entries };
    expect((await as("p9-b", CheckpointVerify, { body })).json.consistent).toBe(true);
    expect(cp.json.seq).toBe(Number((await q1<{ s: string }>(`select max(seq)::text s from rcs_ledger`))!.s));
    expect((await as("p9-b", CheckpointVerify, { body: { ...body, headHash: "0".repeat(64) } })).json.consistent).toBe(false);
  });
});

describe("two-person operator actions", () => {
  beforeAll(async () => {
    await makeUser("op1@p9.test", "platform_admin", null);
    await makeUser("op2@p9.test", "platform_admin", null);
    await makeUser("cand@p9.test", "researcher", null);
    ck.op1 = await loginCookie(Login.POST, "op1@p9.test");
    ck.op2 = await loginCookie(Login.POST, "op2@p9.test");
  });
  it("members cannot use it", async () => {
    expect((await as("p9-a", Actions)).status).toBe(403);
  });
  it("propose → approve by another → execute; the privilege log names the action", async () => {
    const p = await as("op1", Actions, { body: { action: "grant_platform_admin", targetEmail: "cand@p9.test", reason: "Second operator for the beta" } });
    expect(p.status).toBe(201);
    expect((await as("op1", Execute, { params: { id: p.json.id }, body: {} })).json.error).toBe("not_approved");
    expect((await as("op1", Approve, { params: { id: p.json.id }, body: {} })).json.error).toBe("second_person_required");
    expect((await as("op2", Approve, { params: { id: p.json.id }, body: {} })).status).toBe(200);
    expect((await as("op2", Approve, { params: { id: p.json.id }, body: {} })).json.error).toBe("already_approved");
    expect((await as("op1", Execute, { params: { id: p.json.id }, body: {} })).status).toBe(200);
    expect((await as("op1", Execute, { params: { id: p.json.id }, body: {} })).json.error).toBe("already_executed");
    expect((await q1<{ role: string }>(`select role from users where email = 'cand@p9.test'`))!.role).toBe("platform_admin");
    const log = await q1<{ admin_action_id: string }>(`select l.admin_action_id from rcs_privilege_log l join users u on u.id = l.user_id where u.email = 'cand@p9.test' order by l.id desc limit 1`);
    expect(log!.admin_action_id).toBe(p.json.id);
  });
  it("member accounts are never turned into operators; nobody approves their own account", async () => {
    const p = await as("op1", Actions, { body: { action: "grant_platform_admin", targetEmail: "p9-a@p9.test", reason: "Should be refused at execution" } });
    await as("op2", Approve, { params: { id: p.json.id }, body: {} });
    expect((await as("op2", Execute, { params: { id: p.json.id }, body: {} })).json.error).toBe("role_not_eligible");
    const self = await as("op1", Actions, { body: { action: "revoke_platform_admin", targetEmail: "op2@p9.test", reason: "Testing the self-approval refusal" } });
    expect((await as("op2", Approve, { params: { id: self.json.id }, body: {} })).json.error).toBe("cannot_approve_own_account");
  });
  it("the table is append-only", async () => {
    await expect(q(`delete from rcs_admin_actions`)).rejects.toThrow(/append-only/);
  });
});

describe("headers and ledger", () => {
  it("security headers on every path", async () => {
    const h = (await nextConfig.headers!())[0];
    expect(h.source).toBe("/:path*");
    const keys = h.headers.map((x) => x.key);
    expect(keys).toEqual(expect.arrayContaining(["Content-Security-Policy", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]));
    expect(h.headers.find((x) => x.key === "Content-Security-Policy")!.value).toMatch(/frame-ancestors 'none'/);
  });
  it("ledger verifies with ix_run entries", async () => {
    expect((await q<{ n: number }>(`select count(*)::int n from rcs_ledger where record_type = 'ix_run'`))[0].n).toBe(1);
    const v = await verifyLedger();
    expect(v.chainIntact).toBe(true);
    expect(v.mismatches).toEqual([]);
  });
});
