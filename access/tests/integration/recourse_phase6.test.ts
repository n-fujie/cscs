import { beforeAll, describe, expect, it } from "vitest";
import { call, loginCookie, makeOrg, makeUser, q, q1 } from "./helpers";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Cases from "@/app/api/v1/org/cases/route";
import * as CaseOne from "@/app/api/v1/org/cases/[id]/route";
import * as Access from "@/app/api/v1/org/cases/[id]/access/route";
import * as RouteA from "@/app/api/v1/org/cases/[id]/route-assignment/route";
import * as Funnel from "@/app/api/v1/org/recourse/route";
import * as Sim from "@/app/api/v1/org/recourse/sim/route";
import * as Guarantors from "@/app/api/v1/org/guarantors/route";
import * as Funding from "@/app/api/v1/org/guarantors/[id]/funding/route";
import * as Exit from "@/app/api/v1/org/guarantors/[id]/exit/route";
import * as Ledger from "@/app/api/v1/org/guarantors/[id]/ledger/route";
import * as Allocations from "@/app/api/v1/org/allocations/route";
import * as AllocationOne from "@/app/api/v1/org/allocations/[id]/route";

// Recourse After Approval as software rules, in a synthetic organisation. No real lease, guarantee or payment.
const ck: Record<string, string> = {};
let ORG = "", OTHER = "";
const tok = () => crypto.randomUUID().replace(/-/g, "");
const newCase = async (refCode: string) => (await call(Cases.POST, { cookie: ck.worker, body: { refCode } })).json.case.id as string;
const rec = (who: string, id: string, body: Record<string, unknown>) => call(Access.POST, { cookie: ck[who], params: { id }, body });

beforeAll(async () => {
  ORG = await makeOrg("Recourse Org");
  OTHER = await makeOrg("Recourse Other");
  await makeUser("p6-admin@t.test", "org_admin", ORG);
  await makeUser("p6-worker@t.test", "caseworker", ORG);
  await makeUser("p6-viewer@t.test", "viewer", ORG);
  await makeUser("p6-other@t.test", "org_admin", OTHER);
  ck.admin = await loginCookie(Login.POST, "p6-admin@t.test");
  ck.worker = await loginCookie(Login.POST, "p6-worker@t.test");
  ck.viewer = await loginCookie(Login.POST, "p6-viewer@t.test");
  ck.other = await loginCookie(Login.POST, "p6-other@t.test");
});

describe("access states after approval", () => {
  let id = "";
  it("records states in order; approval does not imply anything later", async () => {
    id = await newCase("RA-1");
    expect((await rec("worker", id, { stage: "moved_in", occurredOn: "2026-12-10", evidence: "Keys" })).json.error).toBe("requires_contract_signed");
    expect((await rec("worker", id, { stage: "reached", occurredOn: "2026-12-01" })).status).toBe(201);
    expect((await rec("worker", id, { stage: "approved_conditional", occurredOn: "2026-12-02" })).status).toBe(201);
    expect((await rec("worker", id, { stage: "timely", occurredOn: "2026-12-03" })).json.error).toBe("requires_approved");
    for (const [stage, on] of [["approved", "2026-12-03"], ["timely", "2026-12-03"], ["unit_offered", "2026-12-04"]] as const)
      expect((await rec("worker", id, { stage, occurredOn: on })).status).toBe(201);
    const g = await call(Access.GET, { cookie: ck.viewer, params: { id } });
    expect(g.json.reading.gap).toBe("unit_no_contract");
    expect(g.json.reading.route).toBe("never_effective");
  });
  it("contract and possession need evidence; possession sets the case's move-in date", async () => {
    expect((await rec("worker", id, { stage: "contract_signed", occurredOn: "2026-12-05" })).json.error).toBe("evidence_required");
    expect((await rec("worker", id, { stage: "contract_signed", occurredOn: "2026-12-05", evidence: "Signed lease (synthetic)" })).status).toBe(201);
    expect((await rec("worker", id, { stage: "moved_in", occurredOn: "2026-12-04", evidence: "Keys" })).json.error).toBe("before_prerequisite");
    expect((await rec("worker", id, { stage: "support_lapsed", occurredOn: "2026-12-06", note: "Caseworker change" })).status).toBe(201);
    expect((await rec("worker", id, { stage: "moved_in", occurredOn: "2026-12-08", evidence: "Key handover note" })).status).toBe(201);
    const k = (await call(CaseOne.GET, { cookie: ck.viewer, params: { id } })).json.case;
    expect(k.moved_in_on).toBe("2026-12-08");
    const g = (await call(Access.GET, { cookie: ck.viewer, params: { id } })).json;
    expect(g.reading.gap).toBe("possessed");
    expect(g.reading.route).toBe("interrupted");
    expect((await rec("worker", id, { stage: "support_restored", occurredOn: "2026-12-09" })).status).toBe(201);
    expect((await call(Access.GET, { cookie: ck.viewer, params: { id } })).json.reading.route).toBe("recovered");
    expect((await rec("worker", id, { stage: "retained_30", occurredOn: "2027-01-07", evidence: "Tenancy confirmed by landlord" })).status).toBe(201);
    expect((await q1<{ retained_30: string }>(`select retained_30 from cases where id = $1`, [id]))!.retained_30).toBe("yes");
  });
  it("the database refuses possession without evidence and a duplicated state", async () => {
    await expect(q(`insert into case_access_events (case_id, org_id, stage, occurred_on) values ($1,$2,'retained_90','2027-03-01')`, [id, ORG])).rejects.toThrow(/check/);
    await expect(q(`insert into case_access_events (case_id, org_id, stage, occurred_on, evidence) values ($1,$2,'approved','2026-12-03','x')`, [id, ORG])).rejects.toThrow(/duplicate|unique/);
  });
  it("viewers cannot record; another organisation cannot see the case", async () => {
    expect((await rec("viewer", id, { stage: "retained_90", occurredOn: "2027-03-01", evidence: "x" })).status).toBe(403);
    expect((await call(Access.GET, { cookie: ck.other, params: { id } })).status).toBe(404);
  });
  it("the funnel counts approved-but-not-moved-in per route; the staffed route is a control", async () => {
    const id2 = await newCase("RA-2");
    await rec("worker", id2, { stage: "approved", occurredOn: "2026-12-02" });
    expect((await call(RouteA.PUT, { cookie: ck.worker, params: { id: id2 }, body: { route: "staffed" }, method: "PUT" })).status).toBe(200);
    const f = (await call(Funnel.GET, { cookie: ck.viewer })).json;
    expect(f.all.stages.approved).toBe(2);
    expect(f.all.stages.moved_in).toBe(1);
    expect(f.all.approvedNotMovedIn).toBe(1);
    expect(f.staffed.cases).toBe(1);
    expect(f.staffed.stages.approved).toBe(1);
    expect(JSON.stringify(f)).not.toMatch(/score|rank/i);
  });
});

describe("reserve headroom, sponsor exit and run-off", () => {
  let gid = "", c1 = "", c2 = "", c3 = "", a1 = "";
  const alloc = (caseId: string, amountYen = 210_000) => call(Allocations.POST, { cookie: ck.admin, body: { guarantorId: gid, caseId, amountYen, termEnd: "2028-12-31", idempotencyKey: tok() } });
  it("without recorded liquidity only the caps apply (Book I behaviour kept)", async () => {
    gid = (await call(Guarantors.POST, { cookie: ck.admin, body: { name: "Pool R", capTotalYen: 10_000_000, capPerCaseYen: 210_000, termMonths: 24 } })).json.guarantor.id;
    c1 = await newCase("RG-1"); c2 = await newCase("RG-2"); c3 = await newCase("RG-3");
    const r = await alloc(c1);
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    a1 = r.json.id ?? r.json.allocation?.id;
    expect((await call(Ledger.GET, { cookie: ck.viewer, params: { id: gid } })).json.ledger.funded).toBe(false);
  });
  it("with liquidity, B − E must cover the new cap; a denial is recorded, not hidden", async () => {
    expect((await call(Funding.POST, { cookie: ck.worker, params: { id: gid }, body: { kind: "opening", amountYen: 420_000 } })).status).toBe(403);
    expect((await call(Funding.POST, { cookie: ck.admin, params: { id: gid }, body: { kind: "opening", amountYen: 420_000 } })).status).toBe(201);
    expect((await call(Funding.POST, { cookie: ck.admin, params: { id: gid }, body: { kind: "opening", amountYen: 1 } })).json.error).toBe("opening_exists");
    expect((await alloc(c2)).status).toBe(201);
    const denied = await alloc(c3);
    expect(denied.json.error).toBe("reserve_headroom");
    const L = (await call(Ledger.GET, { cookie: ck.viewer, params: { id: gid } })).json.ledger;
    expect(L).toMatchObject({ funded: true, liquid: 420_000, outstanding: 420_000, headroom: 0, denials: { headroom: 1, sponsor_exit: 0 } });
  });
  it("a claim draws down cash and exposure; a top-up restores headroom", async () => {
    expect(a1).toBeTruthy();
    expect((await call(AllocationOne.PATCH, { cookie: ck.admin, params: { id: a1 }, method: "PATCH", body: { action: "claim", claimYen: 100_000 } })).status).toBe(200);
    let L = (await call(Ledger.GET, { cookie: ck.viewer, params: { id: gid } })).json.ledger;
    expect(L).toMatchObject({ liquid: 320_000, outstanding: 210_000, headroom: 110_000, paidClaims: 100_000 });
    await call(Funding.POST, { cookie: ck.admin, params: { id: gid }, body: { kind: "top_up", amountYen: 100_000 } });
    expect((await alloc(c3)).status).toBe(201);
    L = (await call(Ledger.GET, { cookie: ck.viewer, params: { id: gid } })).json.ledger;
    expect(L.headroom).toBe(0);
  });
  it("after a sponsor exit no new commitment is made, and existing ones remain claimable as run-off", async () => {
    expect((await call(Exit.POST, { cookie: ck.admin, params: { id: gid }, body: { reason: "Sponsor withdrew (synthetic)" } })).status).toBe(200);
    const c4 = await newCase("RG-4");
    expect((await alloc(c4)).json.error).toBe("sponsor_exited");
    const open = await q1<{ id: string }>(`select id from guarantee_allocations where guarantor_id = $1 and case_id = $2`, [gid, c2]);
    expect((await call(AllocationOne.PATCH, { cookie: ck.admin, params: { id: open!.id }, method: "PATCH", body: { action: "claim", claimYen: 70_000 } })).status).toBe(200);
    const L = (await call(Ledger.GET, { cookie: ck.viewer, params: { id: gid } })).json.ledger;
    expect(L.runOffClaims).toBe(70_000);
    expect(L.denials).toEqual({ headroom: 1, sponsor_exit: 1 });
    expect((await call(Funding.POST, { cookie: ck.admin, params: { id: gid }, body: { kind: "top_up", amountYen: 1000 } })).json.error).toBe("sponsor_exited");
    expect((await call(Ledger.GET, { cookie: ck.other, params: { id: gid } })).status).toBe(404);
  });
});

describe("first-panel simulator", () => {
  it("runs on own seeds with no invariant violation and the staffed null holds", async () => {
    const r = await call(Sim.GET, { cookie: ck.viewer, path: "/api/v1/org/recourse/sim?seeds=1&subset=capture" });
    expect(r.status).toBe(200);
    expect(r.json.conditions).toBe(16);
    expect(r.json.violations).toEqual([]);
    expect(r.json.staffedIdentical).toBe(true);
    expect(r.json.sixCase.residual).toBe(2_940_000);
    expect((await call(Sim.GET, { cookie: ck.viewer, path: "/api/v1/org/recourse/sim?seeds=99" })).status).toBe(400);
  });
});
