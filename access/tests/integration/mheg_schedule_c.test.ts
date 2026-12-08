import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, loginCookie, makeOrg, makeUser, q } from "./helpers";
import { pool } from "@/lib/db";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Mheg from "@/app/api/v1/org/mheg/route";
import * as MhegItem from "@/app/api/v1/org/mheg/[id]/route";
import * as Determination from "@/app/api/v1/org/mheg/[id]/determination/route";
import * as Closing from "@/app/api/v1/org/mheg/[id]/closing/route";

// Final audit: MHEG brought into line with Book I Schedule C.
let worker = "", viewer = "", other = "";
beforeAll(async () => {
  const A = await makeOrg("MHEG Org A"), B = await makeOrg("MHEG Org B");
  await makeUser("mheg-worker@mheg.test", "caseworker", A);
  await makeUser("mheg-viewer@mheg.test", "viewer", A);
  await makeUser("mheg-other@mheg.test", "caseworker", B);
  worker = await loginCookie(Login.POST, "mheg-worker@mheg.test");
  viewer = await loginCookie(Login.POST, "mheg-viewer@mheg.test");
  other = await loginCookie(Login.POST, "mheg-other@mheg.test");
});
afterAll(async () => { await pool().end(); });

const finding = (conditionNo: number, status: string, evidence = "record") => ({ conditionNo, basis: "proposed_norm", status, criterion: "c", responsible: "r", evidence, evidenceChallenge: null, nextReview: "2027-03-01", note: null });
const list = async () => (await call(Mheg.GET, { cookie: worker })).json.assessments as any[];

describe("MHEG Schedule C", () => {
  let id = "", fund = "";
  it("separate records for the screening decision and the fund's consequential decision", async () => {
    const a = await call(Mheg.POST, { cookie: worker, body: { subject: "Screening of applicant", decisionKind: "screening", treatment: "Automated affordability screen", decisionDate: "2026-11-02", opportunity: "Unit 4B", jurisdiction: "JP", authority: "Landlord tenancy policy §3" } });
    const b = await call(Mheg.POST, { cookie: worker, body: { subject: "Fund bridge refusal", decisionKind: "fund_consequential" } });
    expect(a.status).toBe(201); expect(b.status).toBe(201);
    id = a.json.assessment.id; fund = b.json.assessment.id;
    const rows = await list();
    const r = rows.find((x) => x.id === id);
    expect(r.items).toHaveLength(12);
    expect(r.items.every((i: any) => i.status === "unestablished")).toBe(true);
    expect(r.verdict).toBe("not_assessed");
    expect(rows.find((x) => x.id === fund).decision_kind).toBe("fund_consequential");
  });
  it("guarantees are assessed only after a high-impact determination", async () => {
    expect((await call(MhegItem.PATCH, { cookie: worker, method: "PATCH", params: { id }, body: finding(1, "established") })).json.error).toBe("determine_high_impact_first");
    await call(Determination.POST, { cookie: worker, params: { id: fund }, body: { highImpact: false, reason: "Only a reminder letter" } });
    expect((await call(MhegItem.PATCH, { cookie: worker, method: "PATCH", params: { id: fund }, body: finding(1, "established") })).json.error).toBe("not_high_impact");
    expect((await list()).find((x) => x.id === fund).verdict).toBe("not_high_impact");
    expect((await call(Determination.POST, { cookie: worker, params: { id }, body: { highImpact: true, reason: "Decides access to housing" } })).status).toBe(200);
  });
  it("old statuses are refused; the three findings are the only values", async () => {
    expect((await call(MhegItem.PATCH, { cookie: worker, method: "PATCH", params: { id }, body: { ...finding(1, "met") } })).status).toBe(400);
  });
  it("conjunctive floor; a later repair keeps the earlier finding", async () => {
    for (let n = 1; n <= 12; n++) await call(MhegItem.PATCH, { cookie: worker, method: "PATCH", params: { id }, body: finding(n, "established") });
    expect((await list()).find((x) => x.id === id).verdict).toBe("established");
    await call(MhegItem.PATCH, { cookie: worker, method: "PATCH", params: { id }, body: finding(12, "contradicted", "Unit lost on Friday") });
    expect((await list()).find((x) => x.id === id).verdict).toBe("defeated");
    await call(MhegItem.PATCH, { cookie: worker, method: "PATCH", params: { id }, body: finding(12, "established", "Replacement unit on Monday") });
    const r = (await list()).find((x) => x.id === id);
    expect(r.verdict).toBe("established");
    const hist = r.history.filter((h: any) => h.condition_no === 12).map((h: any) => h.evidence);
    expect(hist).toEqual(["record", "Unit lost on Friday", "Replacement unit on Monday"]);
  });
  it("three dated closing answers; an answer is not replaced; the third may stay open", async () => {
    expect((await call(Closing.POST, { cookie: worker, params: { id }, body: { question: "access", answer: "Lease signed, keys received", answeredOn: "2026-12-01" } })).status).toBe(200);
    expect((await call(Closing.POST, { cookie: worker, params: { id }, body: { question: "access", answer: "changed", answeredOn: "2026-12-02" } })).json.error).toBe("already_answered");
    expect((await call(Closing.POST, { cookie: worker, params: { id }, body: { question: "rule", answer: "x" } })).status).toBe(400);
    const r = (await list()).find((x) => x.id === id);
    expect([r.access_answer, r.access_answered_on, r.next_answer]).toEqual(["Lease signed, keys received", "2026-12-01", null]);
  });
  it("a viewer cannot write; another organisation cannot reach the record", async () => {
    expect((await call(Determination.POST, { cookie: viewer, params: { id }, body: { highImpact: true, reason: "x" } })).status).toBe(403);
    expect((await call(Closing.POST, { cookie: other, params: { id }, body: { question: "rule", answer: "x", answeredOn: "2026-12-01" } })).status).toBe(404);
    expect((await call(MhegItem.PATCH, { cookie: other, method: "PATCH", params: { id }, body: finding(1, "contradicted") })).status).toBe(404);
    const n = await q(`select 1 from mheg_findings where assessment_id = $1 and condition_no = 1`, [id]);
    expect(n).toHaveLength(1);
  });
});
