import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import http from "node:http";
import { Client } from "pg";
import { call, loginCookie, makeOrg, makeUser, PASSWORD, q, q1 } from "./helpers";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Logout from "@/app/api/v1/auth/logout/route";
import * as Reset from "@/app/api/v1/auth/password-reset/route";
import * as ResetConfirm from "@/app/api/v1/auth/password-reset/confirm/route";
import * as Invite from "@/app/api/v1/org/members/invitations/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Assist from "@/app/api/v1/rcs/ai-assist/route";
import * as AssistOne from "@/app/api/v1/rcs/ai-assist/[id]/route";
import * as Models from "@/app/api/v1/rcs/ai-assist/models/route";
import * as Health from "@/app/api/v1/health/route";
import { modeAllows, modeState } from "@/lib/mode";
import { signupMode } from "@/lib/rcs/security";
import { createCase } from "@/lib/repo/cases";
import { startSink } from "@/lib/mail/sink";
import { buildMessage, sendMail } from "@/lib/mail/smtp";
import { deliverPending } from "@/lib/mail/deliver";
import { groundOutput, localAiConfig, runAssist } from "@/lib/ai/local";

// Phase 10: service modes, mail, local AI, erasure log. Runs last (shared database).
const URL_ = process.env.DATABASE_URL!;
const tokenIn = async (to: string, kind: string) => {
  const m = await q1<{ body: string }>(`select body from rcs_outbox where to_address = $1 and kind = $2 order by id desc limit 1`, [to, kind]);
  return m?.body.match(/#t=([A-Za-z0-9_-]+)/)?.[1] ?? null;
};

describe("service modes (§8)", () => {
  afterAll(() => vi.unstubAllEnvs());
  it("defaults: local research outside production; nothing regulated in any mode", () => {
    vi.stubEnv("CSCS_MODE", "");
    expect(modeState().effective).toBe("local_research");
    for (const m of ["local_research", "synthetic_demo", "invite_beta", "public_service", "regulated_services"]) {
      vi.stubEnv("CSCS_MODE", m);
      expect(modeAllows().regulated).toBe(false);
    }
  });
  it("Public Service is not entered without operator details and a recorded legal review", () => {
    vi.stubEnv("CSCS_MODE", "public_service");
    const s = modeState();
    expect(s.effective).toBe("invite_beta");
    expect(s.blockers.join(" ")).toMatch(/Operator detail missing/);
    expect(s.blockers.join(" ")).toMatch(/legal review/);
  });
  it("Regulated Services is never entered, even with every detail supplied", () => {
    vi.stubEnv("CSCS_MODE", "regulated_services");
    for (const k of ["OPERATOR_NAME", "OPERATOR_ADDRESS", "OPERATOR_REPRESENTATIVE", "OPERATOR_DATA_CONTROLLER", "OPERATOR_CONTACT_EMAIL", "OPERATOR_HOSTING", "CSCS_LEGAL_REVIEW_REF"]) vi.stubEnv(k, "x");
    expect(modeState().effective).toBe("invite_beta");
    vi.stubEnv("CSCS_MODE", "public_service");
    expect(modeState().effective).toBe("public_service");
    for (const k of ["OPERATOR_NAME", "OPERATOR_ADDRESS", "OPERATOR_REPRESENTATIVE", "OPERATOR_DATA_CONTROLLER", "OPERATOR_CONTACT_EMAIL", "OPERATOR_HOSTING", "CSCS_LEGAL_REVIEW_REF"]) vi.stubEnv(k, "");
  });
  it("Public Synthetic Demo: open signup, no housing-screening intake", async () => {
    vi.stubEnv("CSCS_MODE", "synthetic_demo");
    vi.stubEnv("RCS_SIGNUP", "");
    expect(signupMode()).toBe("open");
    expect(modeAllows().housingIntake).toBe(false);
    const org = await makeOrg("Demo org P10");
    const u = await makeUser("demo-admin@p10.test", "org_admin", org);
    await expect(createCase(org, u, { refCode: "DEMO-1" } as never)).rejects.toMatchObject({ status: 403, code: "mode_refuses_housing_intake" });
    vi.stubEnv("CSCS_MODE", "invite_beta");
    expect(signupMode()).toBe("invite");
    vi.stubEnv("RCS_SIGNUP", "open");
    vi.stubEnv("CSCS_MODE", "");
  });
  it("the database forces every data_kind to synthetic in a demo session, and leaves other sessions alone", async () => {
    const demo = new Client({ connectionString: URL_, options: "-c cscs.mode=synthetic_demo" });
    const plain = new Client({ connectionString: URL_ });
    await demo.connect(); await plain.connect();
    try {
      const a = await demo.query(`insert into organizations (name, kind, data_kind) values ('Real?','other','real') returning data_kind`);
      expect(a.rows[0].data_kind).toBe("synthetic");
      const b = await plain.query(`insert into organizations (name, kind, data_kind) values ('Real','other','real') returning data_kind`);
      expect(b.rows[0].data_kind).toBe("real");
      const n = await plain.query(`select count(distinct event_object_table)::int n from information_schema.triggers where trigger_name = 'cscs_demo_data_kind'`);
      const t = await plain.query(`select count(distinct c.table_name)::int n from information_schema.columns c join information_schema.tables tb using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'data_kind' and tb.table_type = 'BASE TABLE'`);
      expect(n.rows[0].n).toBe(t.rows[0].n);
    } finally { await demo.end(); await plain.end(); }
  });
  it("health reports the effective mode", async () => {
    const r = await call(Health.GET);
    expect(r.json.mode).toBe("local_research");
  });
});

describe("mail (§6)", () => {
  let sink: Awaited<ReturnType<typeof startSink>>;
  beforeAll(async () => { sink = await startSink(0); });
  afterAll(async () => { await sink.close(); });

  it("password reset: the same answer for known and unknown addresses; only a known one gets a message", async () => {
    await makeUser("reset@p10.test", "researcher", null);
    const before = await q1<{ n: number }>(`select count(*)::int n from rcs_outbox`);
    expect((await call(Reset.POST, { body: { email: "nobody@p10.test" } })).status).toBe(202);
    expect((await q1<{ n: number }>(`select count(*)::int n from rcs_outbox`))!.n).toBe(before!.n);
    expect((await call(Reset.POST, { body: { email: "RESET@p10.test" } })).status).toBe(202);
    expect(await tokenIn("reset@p10.test", "password_reset")).toBeTruthy();
  });
  it("the link sets a new password once, ends every session, and sends a security notice", async () => {
    await loginCookie(Login.POST, "reset@p10.test");
    const token = (await tokenIn("reset@p10.test", "password_reset"))!;
    expect((await call(ResetConfirm.POST, { body: { token, password: "short" } })).status).toBe(400);
    expect((await call(ResetConfirm.POST, { body: { token, password: "a-brand-new-password" } })).json.kind).toBe("password_reset");
    expect((await call(ResetConfirm.POST, { body: { token, password: "another-new-password" } })).json.error).toBe("token_invalid");
    expect(await q(`select 1 from sessions s join users u on u.id = s.user_id where u.email = 'reset@p10.test'`)).toHaveLength(0);
    expect((await call(Login.POST, { body: { email: "reset@p10.test", password: PASSWORD } })).status).toBe(401);
    expect((await call(Login.POST, { body: { email: "reset@p10.test", password: "a-brand-new-password" } })).status).toBe(200);
    expect(await q(`select 1 from rcs_outbox where to_address = 'reset@p10.test' and kind = 'security_notice'`)).toHaveLength(1);
  });
  it("an organisation admin invites by email; the member chooses the password; an unused invitation cannot sign in", async () => {
    const org = await makeOrg("Invite org P10");
    await makeUser("inv-admin@p10.test", "org_admin", org);
    const ck = await loginCookie(Login.POST, "inv-admin@p10.test");
    const r = await call(Invite.POST, { cookie: ck, body: { email: "newcomer@p10.test", displayName: "Newcomer", role: "caseworker" } });
    expect(r.status).toBe(201);
    expect((await call(Invite.POST, { cookie: ck, body: { email: "newcomer@p10.test", displayName: "Again", role: "viewer" } })).status).toBe(409);
    expect((await call(Login.POST, { body: { email: "newcomer@p10.test", password: "!invited-not-yet-set" } })).status).toBe(401);
    const token = (await tokenIn("newcomer@p10.test", "member_invite"))!;
    expect((await call(ResetConfirm.POST, { body: { token, password: "newcomer-password-1" } })).json.kind).toBe("member_invite");
    expect((await call(Login.POST, { body: { email: "newcomer@p10.test", password: "newcomer-password-1" } })).status).toBe(200);
    expect((await q1<{ v: boolean }>(`select email_verified_at is not null v from users where email = 'newcomer@p10.test'`))!.v).toBe(true);
    // A caseworker cannot invite.
    const cw = ((await call(Login.POST, { body: { email: "newcomer@p10.test", password: "newcomer-password-1" } })).res.headers.get("set-cookie") ?? "").split(";")[0];
    expect((await call(Invite.POST, { cookie: cw, body: { email: "other@p10.test", displayName: "O", role: "viewer" } })).status).toBe(403);
  });
  it("security notices: a new browser, repeated wrong passwords, ending other sessions", async () => {
    await makeUser("notice@p10.test", "researcher", null);
    const login = (ua: string) => call(Login.POST, { body: { email: "notice@p10.test", password: PASSWORD }, headers: { "user-agent": ua } });
    await login("Phone A");
    await login("Phone A");
    expect(await q(`select 1 from rcs_outbox where to_address = 'notice@p10.test' and kind = 'security_notice'`)).toHaveLength(0);
    await login("Laptop B");
    expect(await q(`select 1 from rcs_outbox where to_address = 'notice@p10.test' and kind = 'security_notice'`)).toHaveLength(1);
    for (let i = 0; i < 5; i++) await call(Login.POST, { body: { email: "notice@p10.test", password: "wrong-password" } });
    const n = await q<{ body: string }>(`select body from rcs_outbox where to_address = 'notice@p10.test' and kind = 'security_notice' order by id`);
    expect(n).toHaveLength(2);
    expect(n[1].body).toMatch(/locked/);
  });
  it("logout clears the cookie and asks the browser to drop cached pages", async () => {
    const r = await call(Logout.POST, { body: {} });
    expect(r.res.headers.get("clear-site-data")).toBe('"cache"');
    expect(r.res.headers.get("cache-control")).toBe("no-store");
  });
  it("the outbox is delivered over SMTP to the local capture server, in Japanese and English", async () => {
    const c = new Client({ connectionString: URL_ });
    await c.connect();
    try {
      await c.query(`update rcs_outbox set delivered_at = now() where to_address not like '%@p10.test'`);
      const out = await deliverPending(c, { host: "127.0.0.1", port: sink.port, secure: "none", from: "noreply@cscs.localhost" });
      expect(out.failed).toBe(0);
      expect(out.sent).toBeGreaterThanOrEqual(5);
    } finally { await c.end(); }
    const reset = sink.messages.find((m) => m.to[0] === "reset@p10.test" && /パスワード/.test(m.subject));
    expect(reset).toBeTruthy();
    expect(reset!.text).toMatch(/\/ja\/login\/reset#t=/);
    expect(reset!.text).toMatch(/\/en\/login\/reset#t=/);
    expect(await q(`select 1 from rcs_outbox where to_address like '%@p10.test' and delivered_at is null`)).toHaveLength(0);
  });
  it("a failed delivery is counted and retried, not lost", async () => {
    await q(`insert into rcs_outbox (to_address, subject, body, kind) values ('retry@p10.test','s','b','security_notice')`);
    const c = new Client({ connectionString: URL_ });
    await c.connect();
    try {
      const out = await deliverPending(c, { host: "127.0.0.1", port: 9, secure: "none", from: "noreply@cscs.localhost", timeoutMs: 2000 }, 1);
      expect(out.failed).toBe(1);
    } finally { await c.end(); }
    const m = await q1<{ attempts: number; delivered_at: Date | null; last_error: string }>(`select attempts, delivered_at, last_error from rcs_outbox where to_address = 'retry@p10.test'`);
    expect(m!.attempts).toBe(1);
    expect(m!.delivered_at).toBeNull();
    expect(m!.last_error).toBeTruthy();
  });
  it("plain SMTP and credentials are refused to anything but this machine; headers cannot be injected", async () => {
    await expect(sendMail({ host: "smtp.example.com", port: 25, secure: "none", from: "a@b.test" }, { to: "c@d.test", subject: "s", body: "b" })).rejects.toThrow(/only to this machine/);
    expect(() => buildMessage("a@b.test", { to: "c@d.test\r\nBcc: x@y.test", subject: "s", body: "b" })).toThrow();
    expect(() => buildMessage("a@b.test", { to: "c@d.test", subject: "s\r\nBcc: x@y.test", body: "b" })).toThrow();
  });
});

describe("local AI (§4)", () => {
  let server: http.Server, port = 0, lastBody: any = null, reply: unknown = {};
  let ck = "";
  const MATERIAL = "We measured the decay rate in three samples. The rate was 4.2 per hour in sample A. Limitations: only one instrument was used.";
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let b = "";
      req.on("data", (d) => (b += d));
      req.on("end", () => { lastBody = JSON.parse(b); res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] })); });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    port = (server.address() as { port: number }).port;
    expect((await call(Signup.POST, { body: { email: "ai@p10.test", password: "rcs-ai-password-1", displayName: "Dr AI", handle: "p10-ai", affiliation: null } })).status).toBe(201);
    ck = ((await call(Login.POST, { body: { email: "ai@p10.test", password: "rcs-ai-password-1" } })).res.headers.get("set-cookie") ?? "").split(";")[0];
  });
  afterAll(async () => { vi.unstubAllEnvs(); await new Promise((r) => server.close(r)); });

  it("only a loopback endpoint is accepted; nothing is sent elsewhere", async () => {
    vi.stubEnv("LOCAL_AI_MODEL", "test-model");
    for (const u of ["https://api.example.com/v1", "http://10.0.0.5:11434/v1", "http://127.0.0.1.evil.test/v1", "ftp://127.0.0.1/v1"]) {
      vi.stubEnv("LOCAL_AI_URL", u);
      expect(localAiConfig()).toEqual({ error: expect.stringMatching(/not_loopback|bad_url/) });
      const f = vi.fn();
      expect((await runAssist({ task: "structure", text: MATERIAL }, f as never)).status).toBe("unavailable");
      expect(f).not.toHaveBeenCalled();
    }
    vi.stubEnv("LOCAL_AI_MODEL", "");
    vi.stubEnv("LOCAL_AI_URL", `http://127.0.0.1:${port}/v1`);
    expect((await call(Assist.POST, { cookie: ck, body: { task: "structure", text: MATERIAL } })).json.error).toBe("ai_unavailable");
  });
  it("quotes that are not in the material, and relations between unlisted items, are discarded", () => {
    const g = groundOutput("evidence_candidates", { candidates: [
      { quote: "The rate was 4.2 per hour in sample A.", supports: "decay rate", kind: "measurement" },
      { quote: "The rate was 9.9 per hour.", supports: "invented", kind: "measurement" },
    ] }, { task: "evidence_candidates", text: MATERIAL });
    expect(g.dropped).toBe(1);
    const r = groundOutput("contribution_candidates", { relations: [
      { from: "Paper A", to: "Paper B", relation: "builds_on", quote: "We measured the decay rate" },
      { from: "Paper A", to: "Someone", relation: "builds_on", quote: "We measured the decay rate" },
    ] }, { task: "contribution_candidates", text: MATERIAL, items: ["Paper A", "Paper B"] });
    expect(r.dropped).toBe(1);
  });
  it("the output has no place for a score, rank or fraud finding: extra fields are dropped", () => {
    const g = groundOutput("structure", { question: "q", score: 97, rank: 1, fraud: true, claims: [], methods: [], data: [], limitations: [] }, { task: "structure", text: MATERIAL });
    expect(Object.keys(g.output as object).sort()).toEqual(["claims", "data", "limitations", "methods", "question"]);
  });
  it("a suggestion is stored as unverified inference, apart from evidence, without the material itself", async () => {
    vi.stubEnv("LOCAL_AI_MODEL", "test-model");
    vi.stubEnv("LOCAL_AI_URL", `http://127.0.0.1:${port}/v1`);
    reply = { candidates: [{ quote: "Limitations: only one instrument was used.", supports: "scope limit", kind: "method" }, { quote: "fabricated", supports: "x", kind: "other" }] };
    // Phase 11 §8: only a registered (IROS ai_model) model's output is kept.
    expect((await call(Assist.POST, { cookie: ck, body: { task: "evidence_candidates", text: MATERIAL } })).json.error).toBe("ai_model_not_registered");
    expect((await call(Models.POST, { cookie: ck, body: { name: "test-model" } })).status).toBe(201);
    const evBefore = await q1<{ n: number }>(`select count(*)::int n from rcs_evidence`);
    const r = await call(Assist.POST, { cookie: ck, body: { task: "evidence_candidates", text: MATERIAL } });
    expect(r.status).toBe(201);
    expect(r.json.status).toBe("unverified");
    expect(r.json.dropped).toBe(1);
    expect(lastBody.model).toBe("test-model");
    expect(lastBody.messages[0].content).toMatch(/never score, rate or rank people/);
    expect((await q1<{ n: number }>(`select count(*)::int n from rcs_evidence`))!.n).toBe(evBefore!.n);
    const row = await q1<{ output: unknown; input_sha256: string }>(`select output, input_sha256 from ai_suggestions where id = $1`, [r.json.id]);
    expect(JSON.stringify(row)).not.toContain("decay rate in three samples");
    expect((await call(AssistOne.PATCH, { cookie: ck, params: { id: r.json.id }, body: { status: "adopted" } })).json.error).toBe("adopted_ref_required");
    expect((await call(AssistOne.PATCH, { cookie: ck, params: { id: r.json.id }, body: { status: "adopted", adoptedRef: "evidence/EV-1" } })).status).toBe(200);
    const list = await call(Assist.GET, { cookie: ck });
    expect(list.json.available).toBe(true);
    expect(list.json.suggestions[0].status).toBe("adopted");
  });
});

describe("erasure log (§5)", () => {
  it("deleting an account or a case leaves only a hash of its id", async () => {
    const id = await makeUser("erase@p10.test", "researcher", null);
    await q(`delete from users where id = $1`, [id]);
    const r = await q<{ subject_hash: string }>(`select subject_hash from erasure_log where subject_type = 'user' and subject_hash = cscs_erasure_hash('user', $1)`, [id]);
    expect(r).toHaveLength(1);
    expect(r[0].subject_hash).not.toContain(id);
  });
});
