import { beforeAll, describe, expect, it } from "vitest";
import { call, q, q1 } from "./helpers";
import { verifyLedger } from "@/lib/rcs/ledger";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Cases from "@/app/api/v1/protection/cases/route";
import * as CaseOne from "@/app/api/v1/protection/cases/[id]/route";
import * as Evidence from "@/app/api/v1/protection/cases/[id]/evidence/route";
import * as Candidates from "@/app/api/v1/protection/cases/[id]/candidates/route";
import * as Profile from "@/app/api/v1/protection/cases/[id]/profile/route";
import * as Restrictions from "@/app/api/v1/protection/cases/[id]/restrictions/route";
import * as Obligations from "@/app/api/v1/protection/cases/[id]/obligations/route";
import * as Reviews from "@/app/api/v1/protection/restrictions/[id]/reviews/route";
import * as Findings from "@/app/api/v1/protection/restrictions/[id]/findings/route";
import * as Deliveries from "@/app/api/v1/protection/restrictions/[id]/deliveries/route";
import * as Fulfil from "@/app/api/v1/protection/obligations/[id]/fulfil/route";
import * as Lab from "@/app/api/v1/protection/lab/route";
import { STUDY_A_EXPECTED } from "@/lib/protection/core";

// Book IV as software rules, with fictional members and a constructed case. Nothing here predicts offending,
// scores a person or records a real incident.
const PW = "rcs-phase7-password";
const ck: Record<string, string> = {};
type Opts = NonNullable<Parameters<typeof call>[1]>;
const callM = (mod: Record<string, unknown>, opts: Opts = {}) => {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
};
const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });

async function member(handle: string) {
  const r = await callM(Signup, { body: { email: `${handle}@p7.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation: null } });
  expect(r.status).toBe(201);
  const login = await callM(Login, { body: { email: `${handle}@p7.test`, password: PW } });
  ck[handle] = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
}

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const caseBody = (code: string) => ({
  code, operation: "Payment from the emergency reserve", endpoint: "Payment not authorised by contract v3", boundary: "Cooperative reserve, two offices",
  horizon: "30 days", ruleVersion: "v3",
});
let caseId = "", otherCaseId = "", evId = "", otherEvId = "", rid = "";
const restriction = (over: Record<string, unknown> = {}) => ({
  channel: "channel-7", scope: "reserve_administration", ground: "contract_breach", evidence: "Instruction outside contract v3 (fictional)",
  authority: "Rule 4; fund office", decidedOffice: "Fund office", concernsOffice: "Treasurer", alternativeRoute: "Staffed desk keeps ordinary assistance open",
  reviewDue: day(10), ...over,
});

beforeAll(async () => {
  for (const h of ["p7-a", "p7-b", "p7-c"]) await member(h);
});

describe("cases", () => {
  it("members only", async () => {
    expect((await callM(Cases)).status).toBe(401);
  });
  it("opens a constructed case; a real incident is refused; codes are unique", async () => {
    const r = await as("p7-a", Cases, { body: caseBody("PO-1") });
    expect(r.status).toBe(201);
    caseId = r.json.id;
    expect((await as("p7-a", Cases, { body: { ...caseBody("PO-REAL"), dataKind: "real" } })).status).toBe(400);
    expect((await as("p7-b", Cases, { body: caseBody("PO-1") })).status).toBe(409);
    otherCaseId = (await as("p7-b", Cases, { body: caseBody("PO-2") })).json.id;
    const list = await as("p7-c", Cases);
    expect(list.json.cases.map((c: { code: string }) => c.code)).toEqual(expect.arrayContaining(["PO-1", "PO-2"]));
  });
  it("stores no person name, score, risk or danger label", async () => {
    const cols = await q<{ column_name: string; table_name: string }>(`select table_name, column_name from information_schema.columns where table_name like 'po\\_%'`);
    const bad = cols.filter((c) => /(^|_)(name|score|risk|danger|rank|blacklist|predict)/.test(c.column_name));
    expect(bad).toEqual([]);
  });
});

describe("evidence and functional description", () => {
  it("a supported bridge needs its source; clocks stay ordered", async () => {
    const base = { ms: "MS6", window: "T2", bridge: "transmission", claim: "Request reached the fund office", losses: ["temporal"] };
    expect((await as("p7-a", Evidence, { params: { id: caseId }, body: { ...base, status: "supported" } })).status).toBe(422);
    expect((await as("p7-a", Evidence, { params: { id: caseId }, body: { ...base, status: "unresolved", occurredAt: "2026-12-05T10:00:00Z", acquiredAt: "2026-12-04T10:00:00Z" } })).json.error).toBe("acquired_before_occurred");
    const r = await as("p7-a", Evidence, { params: { id: caseId }, body: { ...base, status: "supported", source: "Signed receipt (fictional)", occurredAt: "2026-12-05T10:00:00Z", acquiredAt: "2026-12-05T11:00:00Z", sSpeed: "same day" } });
    expect(r.status).toBe(201);
    evId = r.json.id;
    otherEvId = (await as("p7-b", Evidence, { params: { id: otherCaseId }, body: { ...base, status: "unresolved" } })).json.id;
  });
  it("present/absent needs this case's evidence", async () => {
    expect((await as("p7-a", Candidates, { params: { id: caseId }, body: { candidate: "U", state: "present" } })).json.error).toBe("candidate_evidence_required");
    expect((await as("p7-a", Candidates, { params: { id: caseId }, body: { candidate: "U", state: "present", evidenceId: otherEvId } })).json.error).toBe("evidence_not_in_case");
    expect((await as("p7-a", Candidates, { params: { id: caseId }, body: { candidate: "U", state: "present", evidenceId: evId } })).status).toBe(201);
    expect((await as("p7-a", Candidates, { params: { id: caseId }, body: { candidate: "V", state: "unresolved" } })).status).toBe(201);
  });
  it("records profile relations apart, with evidence when decided", async () => {
    expect((await as("p7-b", Profile, { params: { id: caseId }, body: { dimension: "K", bearer: "Fund office", status: "supported" } })).json.error).toBe("evidence_required");
    expect((await as("p7-b", Profile, { params: { id: caseId }, body: { dimension: "K", bearer: "Fund office", status: "supported", evidence: "Holds the signing key" } })).status).toBe(201);
    expect((await as("p7-b", Profile, { params: { id: caseId }, body: { dimension: "L", bearer: "—", status: "unresolved" } })).status).toBe(201);
  });
});

describe("scoped restriction", () => {
  it("never restricts basic support and never rests on a prohibited ground; attempts are kept", async () => {
    expect((await as("p7-a", Restrictions, { params: { id: caseId }, body: restriction({ scope: "basic_support" }) })).json.error).toBe("scope_not_restrictable");
    expect((await as("p7-a", Restrictions, { params: { id: caseId }, body: restriction({ ground: "poverty" }) })).json.error).toBe("prohibited_ground");
    expect((await as("p7-a", Restrictions, { params: { id: caseId }, body: restriction({ ground: "complaint_against_officer" }) })).json.error).toBe("prohibited_ground");
    const kept = await q<{ codes: string[] }>(`select codes from po_refusals where case_id = $1`, [caseId]);
    expect(kept).toHaveLength(3);
    expect(await q1(`select count(*)::int n from po_restrictions where case_id = $1`, [caseId])).toEqual({ n: 0 });
  });
  it("needs a review within 14 days, an alternative route, and no self-concern", async () => {
    expect((await as("p7-a", Restrictions, { params: { id: caseId }, body: restriction({ reviewDue: day(20) }) })).json.error).toBe("review_too_late");
    expect((await as("p7-a", Restrictions, { params: { id: caseId }, body: restriction({ alternativeRoute: "" }) })).json.error).toBe("alternative_route_required");
    expect((await as("p7-a", Restrictions, { params: { id: caseId }, body: restriction({ concernsOffice: "fund office" }) })).json.error).toBe("decider_conflict");
    expect((await as("p7-a", Restrictions, { params: { id: caseId }, body: restriction({ channel: "Jane Doe" }) })).status).toBe(400);
  });
  it("restricts one operation", async () => {
    const r = await as("p7-a", Restrictions, { params: { id: caseId }, body: restriction() });
    expect(r.status).toBe(201);
    rid = r.json.id;
  });
});

describe("independent review and the separate clocks", () => {
  const detail = async () => (await as("p7-c", CaseOne, { params: { id: caseId } })).json;
  const clockOf = async () => (await detail()).restrictions.find((r: { id: string }) => r.id === rid).clocks;
  it("the decider and the offices involved cannot review", async () => {
    expect((await as("p7-a", Reviews, { params: { id: rid }, body: { outcome: "lift", reason: "x" } })).json.error).toBe("reviewer_is_decider");
    expect((await as("p7-b", Reviews, { params: { id: rid }, body: { outcome: "lift", reason: "x", reviewerOffice: "Treasurer" } })).json.error).toBe("reviewer_not_independent");
  });
  it("two unknown reviews call for escalation and change nothing else", async () => {
    for (let i = 0; i < 2; i++) expect((await as("p7-b", Reviews, { params: { id: rid }, body: { outcome: "unknown", reviewerOffice: "Independent panel" } })).status).toBe(201);
    const k = await clockOf();
    expect(k.escalate).toBe(true);
    expect(k.protective).toBe("active");
    expect(k.protectiveWarrant).toBe("unresolved");
    expect(k.notes).toContain("unknown_not_finding");
  });
  it("retaining sets a new review date; nothing renews by itself", async () => {
    expect((await as("p7-b", Reviews, { params: { id: rid }, body: { outcome: "retain", reason: "Ground persists", reviewerOffice: "Independent panel" } })).json.error).toBe("next_review_required");
    expect((await as("p7-b", Reviews, { params: { id: rid }, body: { outcome: "retain", reason: "Ground persists", reviewerOffice: "Independent panel", nextReviewDue: day(7) } })).status).toBe(201);
    const k = await clockOf();
    expect(k.reviewDue).toBe(day(7));
    expect(k.escalate).toBe(false);
  });
  it("a historical finding survives lifting; clearing is not delivery; a substitute is not the original", async () => {
    expect((await as("p7-c", Findings, { params: { id: rid }, body: { status: "supported" } })).json.error).toBe("evidence_required");
    expect((await as("p7-c", Findings, { params: { id: rid }, body: { status: "supported", evidence: "Receipt and contract v3 (fictional)" } })).status).toBe(201);
    expect((await clockOf()).notes).toContain("history_not_present_warrant");
    expect((await as("p7-c", Reviews, { params: { id: rid }, body: { outcome: "lift", reason: "Second signatory added", reviewerOffice: "Independent panel" } })).status).toBe(201);
    let k = await clockOf();
    expect(k.protective).toBe("lifted");
    expect(k.historical).toBe("supported");
    expect(k.restoration).toBe("none");
    expect(k.notes).toEqual(expect.arrayContaining(["lift_keeps_history", "cleared_not_delivered"]));
    expect((await as("p7-b", Reviews, { params: { id: rid }, body: { outcome: "retain", reason: "x", nextReviewDue: day(3) } })).status).toBe(409);
    expect((await as("p7-c", Deliveries, { params: { id: rid }, body: { kind: "substitute", adequacy: "unresolved", evidence: "Replacement unit offered" } })).status).toBe(201);
    k = await clockOf();
    expect(k.restoration).toBe("substitute");
    expect(k.notes).toContain("substitute_not_restoration");
    expect((await as("p7-c", Deliveries, { params: { id: rid }, body: { kind: "original", adequacy: "adequate", evidence: "Original payment executed" } })).status).toBe(201);
    expect((await clockOf()).restoration).toBe("original");
    expect((await as("p7-c", Deliveries, { params: { id: rid }, body: { kind: "original", adequacy: "adequate", evidence: "again" } })).status).toBe(409);
  });
});

describe("obligations (fourth clock)", () => {
  it("are discharged only by fulfilment evidence, once", async () => {
    const o = await as("p7-a", Obligations, { params: { id: caseId }, body: { bearer: "Fund office", description: "Compensate travel costs", dueOn: day(-1) } });
    expect(o.status).toBe(201);
    const before = (await as("p7-a", CaseOne, { params: { id: caseId } })).json.obligations[0];
    expect(before.state).toBe("overdue");
    expect((await as("p7-b", Fulfil, { params: { id: o.json.id }, body: { fulfilledOn: day(0) } })).status).toBe(400);
    expect((await as("p7-b", Fulfil, { params: { id: o.json.id }, body: { fulfilledOn: day(0), evidence: "Transfer receipt (fictional)" } })).status).toBe(200);
    expect((await as("p7-b", Fulfil, { params: { id: o.json.id }, body: { fulfilledOn: day(0), evidence: "again" } })).status).toBe(409);
  });
});

describe("lab and ledger", () => {
  it("reproduces Study A and keeps Study B's structural checks", async () => {
    const r = await as("p7-c", Lab, { path: "/api/v1/protection/lab?seeds=1" });
    expect(r.status).toBe(200);
    expect(r.json.studyA.positives).toEqual(STUDY_A_EXPECTED.positives);
    expect(r.json.studyA.invariantPairs).toEqual(STUDY_A_EXPECTED.invariantPairs);
    expect(r.json.witnesses.rows).toHaveLength(16);
    expect(r.json.studyB.worlds).toBe(64);
    expect(r.json.studyB.invariants).toEqual({ staffIdentical: true, freezeElevatedIdentical: true, freezeNeverIncreasesBasic: true });
    expect((await as("p7-c", Lab, { path: "/api/v1/protection/lab?seeds=9" })).status).toBe(400);
  });
  it("every write is on the hash chain and verifies", async () => {
    const types = await q<{ record_type: string }>(`select distinct record_type from rcs_ledger where record_type like 'po\\_%'`);
    expect(types.map((t) => t.record_type).sort()).toEqual(["po_delivery", "po_evidence", "po_finding", "po_obligation", "po_restriction", "po_review"]);
    const v = await verifyLedger();
    expect(v.chainIntact).toBe(true);
    expect(v.mismatches).toEqual([]);
  });
});
