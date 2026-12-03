import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { call, loginCookie, makeOrg, makeUser, q, q1 } from "./helpers";
import { pool } from "@/lib/db";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Logout from "@/app/api/v1/auth/logout/route";
import * as Cases from "@/app/api/v1/org/cases/route";
import * as CaseOne from "@/app/api/v1/org/cases/[id]/route";
import * as Stages from "@/app/api/v1/org/cases/[id]/stages/route";
import * as Deadlines from "@/app/api/v1/org/cases/[id]/deadlines/route";
import * as DeadlineOne from "@/app/api/v1/org/deadlines/[id]/route";
import * as Holds from "@/app/api/v1/org/cases/[id]/holds/route";
import * as HoldOne from "@/app/api/v1/org/holds/[id]/route";
import * as Guarantors from "@/app/api/v1/org/guarantors/route";
import * as Allocations from "@/app/api/v1/org/allocations/route";
import * as AllocationOne from "@/app/api/v1/org/allocations/[id]/route";
import * as Governance from "@/app/api/v1/org/governance/route";
import * as Steps from "@/app/api/v1/org/governance/[id]/steps/route";
import * as Audit from "@/app/api/v1/org/audit/route";
import * as Stats from "@/app/api/v1/org/stats/route";
import * as Members from "@/app/api/v1/org/members/route";
import * as Survey from "@/app/api/v1/survey/route";
import * as Reports from "@/app/api/v1/reports/route";
import * as Demo from "@/app/api/v1/demo-requests/route";
import * as Appeal from "@/app/api/v1/appeal/draft/route";
import * as Purge from "@/app/api/v1/maintenance/purge/route";
import * as Inbox from "@/app/api/v1/platform/inbox/route";
import * as Health from "@/app/api/v1/health/route";

let A = "", B = "";
const ck: Record<string, string> = {};

beforeAll(async () => {
  A = await makeOrg("Test Org A");
  B = await makeOrg("Test Org B");
  await makeUser("admin-a@t.test", "org_admin", A);
  await makeUser("admin2-a@t.test", "org_admin", A);
  await makeUser("worker-a@t.test", "caseworker", A);
  await makeUser("viewer-a@t.test", "viewer", A);
  await makeUser("admin-b@t.test", "org_admin", B);
  await makeUser("researcher@t.test", "researcher", null);
  await makeUser("operator@t.test", "platform_admin", null);
  await makeUser("lockme@t.test", "viewer", A);
  for (const who of ["admin-a", "admin2-a", "worker-a", "viewer-a", "admin-b", "researcher", "operator"]) {
    ck[who] = await loginCookie(Login.POST, `${who}@t.test`);
  }
});

afterAll(async () => {
  await pool().end();
});

const tok = () => crypto.randomUUID().replace(/-/g, "");

describe("authentication", () => {
  it("rejects a wrong password without saying whether the email exists", async () => {
    const a = await call(Login.POST, { body: { email: "admin-a@t.test", password: "wrong" } });
    const b = await call(Login.POST, { body: { email: "nobody@t.test", password: "wrong" } });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.json.error).toBe(b.json.error);
  });
  it("locks an account after repeated failures", async () => {
    for (let i = 0; i < 5; i++) await call(Login.POST, { body: { email: "lockme@t.test", password: "wrong" } });
    const r = await call(Login.POST, { body: { email: "lockme@t.test", password: "integration-test-password" } });
    expect(r.status).toBe(423);
  });
  it("sets an httpOnly session cookie and logout invalidates it", async () => {
    const r = await call(Login.POST, { body: { email: "viewer-a@t.test", password: "integration-test-password" } });
    const set = r.res.headers.get("set-cookie") ?? "";
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/SameSite=lax/i);
    const cookie = set.split(";")[0];
    expect((await call(Cases.GET, { cookie })).status).toBe(200);
    await call(Logout.POST, { cookie, body: {} });
    expect((await call(Cases.GET, { cookie })).status).toBe(401);
  });
});

describe("access control", () => {
  it("requires a session", async () => {
    expect((await call(Cases.GET)).status).toBe(401);
  });
  it("rejects cross-site and origin-less mutations", async () => {
    expect((await call(Cases.POST, { cookie: ck["admin-a"], body: { refCode: "X-1" }, origin: "https://evil.example" })).status).toBe(403);
    expect((await call(Cases.POST, { cookie: ck["admin-a"], body: { refCode: "X-2" }, origin: null })).status).toBe(403);
  });
  it("blocks writes by read-only members", async () => {
    expect((await call(Cases.POST, { cookie: ck["viewer-a"], body: { refCode: "V-1" } })).status).toBe(403);
  });
  it("keeps researchers and operators out of case data", async () => {
    expect((await call(Cases.GET, { cookie: ck.researcher })).status).toBe(403);
    expect((await call(Cases.GET, { cookie: ck.operator })).status).toBe(403);
  });
  it("only platform operators can read the inbox", async () => {
    expect((await call(Inbox.GET, { cookie: ck["admin-a"] })).status).toBe(403);
    expect((await call(Inbox.GET, { cookie: ck.operator })).status).toBe(200);
  });
  it("only org admins manage members and read the audit log", async () => {
    expect((await call(Members.GET, { cookie: ck["worker-a"] })).status).toBe(403);
    expect((await call(Audit.GET, { cookie: ck["worker-a"] })).status).toBe(403);
    expect((await call(Members.GET, { cookie: ck["admin-a"] })).status).toBe(200);
  });
});

describe("organisation isolation", () => {
  let caseA = "";
  beforeAll(async () => {
    const r = await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "ISO-1" } });
    caseA = r.json.case.id;
  });
  it("another organisation cannot see, change or delete the case", async () => {
    const list = await call(Cases.GET, { cookie: ck["admin-b"] });
    expect(list.json.cases.some((c: { id: string }) => c.id === caseA)).toBe(false);
    expect((await call(CaseOne.GET, { cookie: ck["admin-b"], params: { id: caseA } })).status).toBe(404);
    expect((await call(CaseOne.PATCH, { cookie: ck["admin-b"], params: { id: caseA }, method: "PATCH", body: { version: 1, status: "closed" } })).status).toBe(404);
    expect((await call(CaseOne.DELETE, { cookie: ck["admin-b"], params: { id: caseA }, method: "DELETE" })).status).toBe(404);
    expect((await call(Deadlines.POST, { cookie: ck["admin-b"], params: { id: caseA }, body: { kind: "eviction", dueOn: "2027-01-01" } })).status).toBe(404);
    expect((await call(Holds.POST, { cookie: ck["admin-b"], params: { id: caseA }, body: { propertyLabel: "x", holdUntil: "2027-01-01" } })).status).toBe(404);
  });
  it("another organisation cannot allocate a guarantee to the case or use the guarantor", async () => {
    const gB = await call(Guarantors.POST, { cookie: ck["admin-b"], body: { name: "B pool", capTotalYen: 1_000_000, capPerCaseYen: 100_000, termMonths: 12 } });
    const r = await call(Allocations.POST, { cookie: ck["admin-b"], body: { guarantorId: gB.json.guarantor.id, caseId: caseA, amountYen: 1000, termEnd: "2027-12-31", idempotencyKey: tok() } });
    expect(r.status).toBe(404);
    const gA = await call(Guarantors.POST, { cookie: ck["admin-a"], body: { name: "A pool", capTotalYen: 1_000_000, capPerCaseYen: 100_000, termMonths: 12 } });
    const r2 = await call(Allocations.POST, { cookie: ck["admin-b"], body: { guarantorId: gA.json.guarantor.id, caseId: caseA, amountYen: 1000, termEnd: "2027-12-31", idempotencyKey: tok() } });
    expect(r2.status).toBe(404);
  });
  it("statistics only count the caller's organisation", async () => {
    const before = (await call(Stats.GET, { cookie: ck["admin-b"] })).json.stats.total;
    await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "ISO-2" } });
    expect((await call(Stats.GET, { cookie: ck["admin-b"] })).json.stats.total).toBe(before);
  });
});

describe("cases", () => {
  it("validates input and rejects duplicate references", async () => {
    expect((await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "bad ref" } })).status).toBe(400);
    expect((await call(Cases.POST, { cookie: ck["worker-a"], rawBody: "{not json" })).status).toBe(400);
    expect((await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "DUP-1" } })).status).toBe(201);
    expect((await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "DUP-1" } })).status).toBe(409);
  });
  it("uses versions so a stale edit cannot overwrite a newer one", async () => {
    const c = (await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "VER-1" } })).json.case;
    expect((await call(CaseOne.PATCH, { cookie: ck["worker-a"], params: { id: c.id }, method: "PATCH", body: { version: 1, screeningBody: "first" } })).status).toBe(200);
    const stale = await call(CaseOne.PATCH, { cookie: ck["worker-a"], params: { id: c.id }, method: "PATCH", body: { version: 1, screeningBody: "second" } });
    expect(stale.status).toBe(409);
    expect(stale.json.error).toBe("version_conflict");
  });
  it("keeps a corrected score distinct from actually moving in", async () => {
    const c = (await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "CORR-1" } })).json.case;
    const p = await call(CaseOne.PATCH, { cookie: ck["worker-a"], params: { id: c.id }, method: "PATCH", body: { version: 1, correctionStatus: "corrected" } });
    expect(p.json.case.correction_status).toBe("corrected");
    expect(p.json.case.moved_in_on).toBeNull();
    // Material access cannot be recorded without a move-in date.
    const s = await call(Stages.POST, { cookie: ck["worker-a"], params: { id: c.id }, body: { version: 2, stage: "material_access_restored_at", done: true } });
    expect(s.status).toBe(422);
    // A case cannot be marked housed without a move-in date.
    expect((await call(CaseOne.PATCH, { cookie: ck["worker-a"], params: { id: c.id }, method: "PATCH", body: { version: 2, status: "housed" } })).status).toBe(422);
    const stats = (await call(Stats.GET, { cookie: ck["admin-a"] })).json.stats;
    expect(stats.correctedNotHoused).toBeGreaterThanOrEqual(1);
    const m = await call(CaseOne.PATCH, { cookie: ck["worker-a"], params: { id: c.id }, method: "PATCH", body: { version: 2, movedInOn: "2026-12-01", status: "housed" } });
    expect(m.status).toBe(200);
    expect((await call(Stages.POST, { cookie: ck["worker-a"], params: { id: c.id }, body: { version: 3, stage: "material_access_restored_at", done: true } })).status).toBe(200);
  });
  it("records reason acknowledged without treating it as a remedy", async () => {
    const c = (await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "STAGE-1" } })).json.case;
    const r = await call(Stages.POST, { cookie: ck["worker-a"], params: { id: c.id }, body: { version: 1, stage: "reason_acknowledged_at", done: true } });
    expect(r.json.case.reason_acknowledged_at).not.toBeNull();
    expect(r.json.case.remedy_executed_at).toBeNull();
    expect(r.json.case.material_access_restored_at).toBeNull();
  });
  it("manages deadlines on the three clocks", async () => {
    const c = (await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "DL-1" } })).json.case;
    const d = await call(Deadlines.POST, { cookie: ck["worker-a"], params: { id: c.id }, body: { kind: "eviction", dueOn: "2027-01-15" } });
    expect(d.status).toBe(201);
    expect(d.json.deadline.clock).toBe("bodily");
    expect((await call(Deadlines.POST, { cookie: ck["worker-a"], params: { id: c.id }, body: { kind: "eviction", dueOn: "2027-02-30" } })).status).toBe(400);
    expect((await call(DeadlineOne.PATCH, { cookie: ck["worker-a"], params: { id: d.json.deadline.id }, method: "PATCH", body: { outcome: "met" } })).status).toBe(200);
    const detail = await call(CaseOne.GET, { cookie: ck["worker-a"], params: { id: c.id } });
    expect(detail.json.deadlines[0].outcome).toBe("met");
  });
  it("deletes a case together with its deadlines and history", async () => {
    const c = (await call(Cases.POST, { cookie: ck["worker-a"], body: { refCode: "DEL-1" } })).json.case;
    await call(Deadlines.POST, { cookie: ck["worker-a"], params: { id: c.id }, body: { kind: "eviction", dueOn: "2027-01-15" } });
    expect((await call(CaseOne.DELETE, { cookie: ck["worker-a"], params: { id: c.id }, method: "DELETE" })).status).toBe(403);
    expect((await call(CaseOne.DELETE, { cookie: ck["admin-a"], params: { id: c.id }, method: "DELETE" })).status).toBe(200);
    expect(await q1(`select 1 from case_deadlines where case_id = $1`, [c.id])).toBeNull();
    expect(await q1(`select 1 from case_events where case_id = $1`, [c.id])).toBeNull();
  });
});

describe("property holds", () => {
  it("cannot be approved by the person who requested them", async () => {
    const c = (await call(Cases.POST, { cookie: ck["admin-a"], body: { refCode: "HOLD-1" } })).json.case;
    const h = await call(Holds.POST, { cookie: ck["admin-a"], params: { id: c.id }, body: { propertyLabel: "Unit 3", holdUntil: "2027-01-10" } });
    expect((await call(HoldOne.PATCH, { cookie: ck["admin-a"], params: { id: h.json.hold.id }, method: "PATCH", body: { decision: "approved" } })).status).toBe(403);
    expect((await call(HoldOne.PATCH, { cookie: ck["worker-a"], params: { id: h.json.hold.id }, method: "PATCH", body: { decision: "approved" } })).status).toBe(403);
    expect((await call(HoldOne.PATCH, { cookie: ck["admin2-a"], params: { id: h.json.hold.id }, method: "PATCH", body: { decision: "approved" } })).status).toBe(200);
    expect((await call(HoldOne.PATCH, { cookie: ck["admin2-a"], params: { id: h.json.hold.id }, method: "PATCH", body: { decision: "approved" } })).status).toBe(409);
    expect((await call(HoldOne.PATCH, { cookie: ck["admin-a"], params: { id: h.json.hold.id }, method: "PATCH", body: { decision: "released" } })).status).toBe(200);
  });
});

describe("collective guarantees (simulation)", () => {
  let gid = "", caseId = "", case2 = "";
  beforeAll(async () => {
    gid = (await call(Guarantors.POST, { cookie: ck["admin-a"], body: { name: "Cap test", capTotalYen: 500_000, capPerCaseYen: 300_000, termMonths: 24 } })).json.guarantor.id;
    caseId = (await call(Cases.POST, { cookie: ck["admin-a"], body: { refCode: "G-1" } })).json.case.id;
    case2 = (await call(Cases.POST, { cookie: ck["admin-a"], body: { refCode: "G-2" } })).json.case.id;
  });
  const alloc = (amountYen: number, key = tok(), id = caseId) => call(Allocations.POST, { cookie: ck["admin-a"], body: { guarantorId: gid, caseId: id, amountYen, termEnd: "2028-12-31", idempotencyKey: key } });

  it("marks guarantors as synthetic and simulation-only", async () => {
    const g = await call(Guarantors.GET, { cookie: ck["admin-a"] });
    expect(g.json.simulationOnly).toBe(true);
    expect((await q1<{ data_kind: string }>(`select data_kind from guarantors where id = $1`, [gid]))!.data_kind).toBe("synthetic");
  });
  it("refuses an allocation above the per-case cap", async () => {
    const r = await alloc(300_001);
    expect(r.status).toBe(422);
    expect(r.json.cap).toBe("per_case");
  });
  it("treats a retried request with the same key as one allocation", async () => {
    const key = tok();
    const a = await alloc(200_000, key);
    const b = await alloc(200_000, key);
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.json.allocation.id).toBe(a.json.allocation.id);
    const n = await q1<{ n: string }>(`select count(*) n from guarantee_allocations where idempotency_key = $1`, [key]);
    expect(Number(n!.n)).toBe(1);
    expect((await alloc(999, key)).status).toBe(409);
  });
  it("never exceeds the total cap, even with concurrent requests", async () => {
    // 200k already active; total cap 500k; ten concurrent 100k requests on another case.
    const results = await Promise.all(Array.from({ length: 10 }, () => alloc(100_000, tok(), case2)));
    const created = results.filter((r) => r.status === 201).length;
    expect(created).toBeLessThanOrEqual(3);
    const sum = await q1<{ s: string }>(`select coalesce(sum(amount_yen),0) s from guarantee_allocations where guarantor_id = $1 and status = 'active'`, [gid]);
    expect(Number(sum!.s)).toBeLessThanOrEqual(500_000);
  });
  it("does not allow a claim larger than the guarantee", async () => {
    const g2 = (await call(Guarantors.POST, { cookie: ck["admin-a"], body: { name: "Claim test", capTotalYen: 1000, capPerCaseYen: 1000, termMonths: 12 } })).json.guarantor.id;
    const c3 = (await call(Cases.POST, { cookie: ck["admin-a"], body: { refCode: "G-3" } })).json.case.id;
    const a = await call(Allocations.POST, { cookie: ck["admin-a"], body: { guarantorId: g2, caseId: c3, amountYen: 1, termEnd: "2028-12-31", idempotencyKey: tok() } });
    expect(a.status).toBe(201);
    const id = a.json.allocation.id;
    expect((await call(AllocationOne.PATCH, { cookie: ck["admin-a"], params: { id }, method: "PATCH", body: { action: "claim", claimYen: 2 } })).status).toBe(422);
    expect((await call(AllocationOne.PATCH, { cookie: ck["admin-a"], params: { id }, method: "PATCH", body: { action: "claim", claimYen: 1 } })).status).toBe(200);
    expect((await call(AllocationOne.PATCH, { cookie: ck["admin-a"], params: { id }, method: "PATCH", body: { action: "release" } })).status).toBe(409);
  });
});

describe("institutional change (Arendt Machine)", () => {
  it("cannot record enforcement before a decision", async () => {
    const it1 = (await call(Governance.POST, { cookie: ck["worker-a"], body: { title: "Accept service contracts", category: "rule_change" } })).json.item;
    expect((await call(Steps.POST, { cookie: ck["worker-a"], params: { id: it1.id }, body: { stage: "enforcement" } })).status).toBe(422);
    await call(Steps.POST, { cookie: ck["worker-a"], params: { id: it1.id }, body: { stage: "decision" } });
    const list = await call(Governance.GET, { cookie: ck["worker-a"] });
    const item = list.json.items.find((x: { id: string }) => x.id === it1.id);
    expect(item.accepted).toBe(true);
    expect(item.implemented).toBe(false);
    expect((await call(Steps.POST, { cookie: ck["worker-a"], params: { id: it1.id }, body: { stage: "enforcement" } })).status).toBe(201);
  });
});

describe("audit log", () => {
  it("records actions and exports them", async () => {
    const r = await call(Audit.GET, { cookie: ck["admin-a"], path: "/api/v1/org/audit?download=1" });
    expect(r.status).toBe(200);
    expect(r.res.headers.get("content-disposition")).toMatch(/attachment/);
    const actions = r.json.log.map((l: { action: string }) => l.action);
    expect(actions).toEqual(expect.arrayContaining(["case.create", "guarantee.allocate", "hold.approved", "auth.login"]));
  });
});

describe("anonymous public inputs", () => {
  const answers = { refusalCount: 1, reasonGiven: 2, factors: [0], outcome: 2, unnecessaryDocs: 0, area: null };
  it("accepts a survey once per device token and stores no identifiers", async () => {
    const token = tok();
    expect((await call(Survey.POST, { body: { token, consent: true, answers } })).status).toBe(201);
    expect((await call(Survey.POST, { body: { token, consent: true, answers } })).status).toBe(409);
    const cols = await q<{ column_name: string }>(`select column_name from information_schema.columns where table_name = 'survey_responses'`);
    expect(cols.map((c) => c.column_name)).not.toEqual(expect.arrayContaining(["ip", "ip_address", "email", "user_agent"]));
    const row = await q1<{ dedupe_hash: string }>(`select dedupe_hash from survey_responses order by created_on desc limit 1`);
    expect(row!.dedupe_hash).not.toContain(token);
  });
  it("hides survey totals until there are at least five answers", async () => {
    const before = await call(Survey.GET);
    expect(before.json.suppressed).toBe(true);
    for (let i = 0; i < 5; i++) await call(Survey.POST, { body: { token: tok(), consent: true, answers } });
    const after = await call(Survey.GET);
    expect(after.json.suppressed).toBe(false);
    // A cell with fewer than five answers is still hidden (-1).
    expect(after.json.dist.reasonGiven[0]).toBe(-1);
  });
  it("accepts reports once and publishes only counts", async () => {
    const token = tok();
    expect((await call(Reports.POST, { body: { token, kind: "unnecessary_document", body: "住民票を3通求められた" } })).status).toBe(201);
    expect((await call(Reports.POST, { body: { token, kind: "unnecessary_document", body: "住民票を3通求められた" } })).status).toBe(409);
    const pub = await call(Reports.GET);
    expect(pub.json.counts.unnecessary_document).toBe(1);
    expect(JSON.stringify(pub.json)).not.toContain("住民票");
  });
  it("requires consent for demo requests and sets a deletion date", async () => {
    const body = { token: tok(), orgName: "Org", orgType: "municipality", contactName: "N", contactEmail: "n@example.com", message: null };
    expect((await call(Demo.POST, { body: { ...body, consent: false } })).status).toBe(400);
    expect((await call(Demo.POST, { body: { ...body, consent: true } })).status).toBe(201);
    const row = await q1<{ days: number }>(`select (delete_after - current_date) days from demo_requests order by created_at desc limit 1`);
    expect(row!.days).toBeGreaterThanOrEqual(364);
  });
});

describe("appeal drafting", () => {
  it("returns the template when AI is not configured", async () => {
    const r = await call(Appeal.POST, { body: { lang: "ja", type: "reason_inquiry", polish: true, fields: { recipient: "保証会社X" } } });
    expect(r.status).toBe(200);
    expect(r.json.ai).toBe("unavailable");
    expect(r.json.text).toContain("保証会社X");
  });
  it("falls back to the template when the AI provider fails", async () => {
    vi.resetModules();
    vi.doMock("@anthropic-ai/sdk", () => {
      class APIError extends Error { status = 500; }
      class Anthropic { beta = { messages: { create: async () => { throw new APIError("boom"); } } }; static APIError = APIError; static AuthenticationError = class extends APIError {}; static RateLimitError = class extends APIError {}; }
      return { default: Anthropic };
    });
    process.env.AI_PROVIDER = "anthropic";
    const Fresh = await import("@/app/api/v1/appeal/draft/route");
    const r = await call(Fresh.POST, { body: { lang: "en", type: "re_review", polish: true, fields: { recipient: "Agency", facts: "call me on 090-1234-5678" } } });
    process.env.AI_PROVIDER = "none";
    vi.doUnmock("@anthropic-ai/sdk");
    expect(r.status).toBe(200);
    expect(r.json.ai).toBe("failed");
    expect(r.json.masked).toBeGreaterThanOrEqual(1);
    expect(r.json.text).toContain("Re: Request for a re-review");
  });
  it("rejects unknown letter types", async () => {
    expect((await call(Appeal.POST, { body: { lang: "ja", type: "lawsuit", fields: {} } })).status).toBe(400);
  });
});

describe("operations", () => {
  it("purge requires the cron secret", async () => {
    expect((await call(Purge.POST, { body: {}, origin: null })).status).toBe(401);
    const ok = await (Purge.POST as (r: unknown) => Promise<Response>)(new (await import("next/server")).NextRequest("http://localhost/api/v1/maintenance/purge", { method: "POST", headers: { "x-cron-secret": "test-cron-secret-value" } }));
    expect(ok.status).toBe(200);
  });
  it("health reports the database", async () => {
    const r = await call(Health.GET);
    expect(r.json.db).toBe("ok");
    expect(r.json.ai).toBe("off");
  });
});
