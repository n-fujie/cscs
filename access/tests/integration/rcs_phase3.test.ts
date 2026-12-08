import { beforeAll, describe, expect, it } from "vitest";
import { call, q, q1 } from "./helpers";
import { tx } from "@/lib/db";
import { record, verifyLedger } from "@/lib/rcs/ledger";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Attest from "@/app/api/v1/constitution/attestations/route";
import * as Refs from "@/app/api/v1/constitution/references/route";
import * as Mandates from "@/app/api/v1/constitution/mandates/route";
import * as MandateOne from "@/app/api/v1/constitution/mandates/[id]/route";
import * as Resources from "@/app/api/v1/constitution/resources/route";
import * as Certs from "@/app/api/v1/constitution/resources/[id]/certificates/route";
import * as Commits from "@/app/api/v1/constitution/resources/[id]/commitments/route";
import * as CommitOne from "@/app/api/v1/constitution/commitments/[id]/route";
import * as Rights from "@/app/api/v1/constitution/resources/[id]/rights/route";
import * as Susp from "@/app/api/v1/constitution/resources/[id]/suspensions/route";
import * as SuspOne from "@/app/api/v1/constitution/suspensions/[id]/route";
import * as Studies from "@/app/api/v1/constitution/thresholds/route";
import * as Findings from "@/app/api/v1/constitution/thresholds/[id]/findings/route";
import * as Time from "@/app/api/v1/constitution/time/route";
import * as Expiry from "@/app/api/v1/constitution/expiry/route";
import * as ExpiryOne from "@/app/api/v1/constitution/expiry/[id]/route";
import * as Gates from "@/app/api/v1/constitution/gates/route";

// Book VII as software rules, with fictional members and synthetic resources. Nothing here is evidence
// about a real institution.
const PW = "rcs-phase3-password";
const ck: Record<string, string> = {};
const pid: Record<string, string> = {};
type Opts = NonNullable<Parameters<typeof call>[1]>;
const callM = (mod: Record<string, unknown>, opts: Opts = {}) => {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
};
const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });

async function member(handle: string) {
  const r = await callM(Signup, { body: { email: `${handle}@p3.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation: null } });
  expect(r.status).toBe(201);
  pid[handle] = r.json.profileId;
  const login = await callM(Login, { body: { email: `${handle}@p3.test`, password: PW } });
  ck[handle] = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
}

/** An adopted collective decision, ledgered like any proposal (the voting path itself is tested in Phase 2). */
async function adopted(kind: "new" | "retire", target: string) {
  return tx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `insert into rcs_proposals (kind, target_code, title, proposed_body, reason, impact_assessment, proposer_id, status, deliberation_ends_at)
       values ($1,$2,'Fictional decision','Body','Reason','Impact',$3,'adopted', now()) returning id`, [kind, target, pid["p3-a"]]);
    await record(c, "proposal", rows[0].id);
    return rows[0].id;
  });
}

beforeAll(async () => {
  for (const h of ["p3-a", "p3-b", "p3-c", "p3-d"]) await member(h);
});

describe("§2–§3 registers and scoped references", () => {
  let research = "", reservation = "";
  it("records an attestation in one register; supported needs evidence", async () => {
    expect((await as("p3-a", Attest, { body: { register: "research_evidence", subjectRef: "op:calib-1", claim: "Calibration replicated", scope: "Run 4", authority: "Lab East", disposition: "supported" } })).status).toBe(422);
    const r = await as("p3-a", Attest, { body: { register: "research_evidence", subjectRef: "op:calib-1", claim: "Calibration replicated", scope: "Run 4", authority: "Lab East", disposition: "supported", evidence: "Independent replication log", fields: { operation_id: "calib-1", research_rank: 1 } } });
    expect(r.status).toBe(201);
    research = r.json.id;
    reservation = (await as("p3-b", Attest, { body: { register: "financial_obligation", subjectRef: "res:77", claim: "Reserve held", scope: "Opportunity 9", authority: "Synthetic pool", disposition: "supported", evidence: "Pool statement (synthetic)", fields: { reservation_id: "res-77", max_exposure: 100, opportunity_id: "opp-9", guarantor_history: "…" } } })).json.id;
  });
  it("refuses research evidence as financial eligibility and keeps the refused attempt on record", async () => {
    const r = await as("p3-b", Refs, { body: { attestationId: research, toRegister: "financial_obligation", kind: "reservation_confirmation", purpose: "Use research rating for credit" } });
    expect(r.status).toBe(422);
    expect(r.json.error).toBe("conversion_refused");
    const kept = await q1<{ outcome: string; refusal_reason: string }>(`select outcome, refusal_reason from cx_references where id = $1`, [r.json.referenceId]);
    expect(kept!.outcome).toBe("refused");
    expect(kept!.refusal_reason).toMatch(/financial guarantee/);
  });
  it("issues a reservation confirmation that carries only the declared fields", async () => {
    const r = await as("p3-b", Refs, { body: { attestationId: reservation, toRegister: "opportunity_delivery", kind: "reservation_confirmation", purpose: "Hold instrument slot" } });
    expect(r.status).toBe(201);
    expect(r.json.carried).toEqual({ reservation_id: "res-77", max_exposure: 100, opportunity_id: "opp-9" });
    expect(r.json.dropped).toEqual(["guarantor_history"]);
  });
});

describe("§4 mandates", () => {
  let review = "";
  it("needs an adopted collective decision about a mandate", async () => {
    const notMandate = await adopted("new", "OPP-9");
    expect((await as("p3-a", Mandates, { body: { proposalId: notMandate, holderHandle: "p3-c", function: "review", scope: "Guarantee appeals", institutionCode: "CONSTITUTION", days: 90 } })).json.error).toBe("proposal_not_a_mandate");
    review = await adopted("new", "MANDATE-REVIEW");
    const r = await as("p3-a", Mandates, { body: { proposalId: review, holderHandle: "p3-c", function: "review", scope: "Guarantee appeals", institutionCode: "CONSTITUTION", days: 90 } });
    expect(r.status).toBe(201);
  });
  it("keeps provision, risk issuance, review and rule change apart, in the application and in the database", async () => {
    const issue = await adopted("new", "MANDATE-ISSUE");
    expect((await as("p3-a", Mandates, { body: { proposalId: issue, holderHandle: "p3-c", function: "risk_issuance", scope: "Pool", institutionCode: "CONSTITUTION", days: 90 } })).json.error).toBe("functions_must_be_separated");
    const inst = await q1<{ id: string }>(`select id from cx_institutions where code = 'CONSTITUTION'`);
    await expect(q(`insert into cx_mandates (holder_id, function, scope, institution_id, proposal_id, ends_at) values ($1,'risk_issuance','x',$2,$3, now() + interval '10 days')`, [pid["p3-c"], inst!.id, issue]))
      .rejects.toThrow(/two separated functions/);
    await expect(q(`insert into cx_mandates (holder_id, function, scope, institution_id, proposal_id, ends_at) values ($1,'review','x',$2,$3, now() + interval '400 days')`, [pid["p3-d"], inst!.id, issue]))
      .rejects.toThrow(/check/);
  });
  it("a holder can step down; then may take another function", async () => {
    const m = (await as("p3-c", Mandates)).json.mandates.find((x: { holder: string; active: boolean }) => x.holder === "p3-c" && x.active);
    expect((await as("p3-c", MandateOne, { params: { id: m.id }, body: { action: "resign", reason: "Rotation" } })).status).toBe(200);
    const issue = await adopted("new", "MANDATE-ISSUE-2");
    expect((await as("p3-a", Mandates, { body: { proposalId: issue, holderHandle: "p3-c", function: "risk_issuance", scope: "Pool", institutionCode: "CONSTITUTION", days: 30 } })).status).toBe(201);
    const cc = (await as("p3-d", Mandates)).json.creditorClass;
    expect(cc.notes.join(" ")).toMatch(/one member, one vote/);
  });
});

describe("§3 capacity and productive resources", () => {
  let res = "", c1 = "";
  const period = new Date(Date.now() + 86_400_000);
  it("one physical resource cannot be registered twice; a real financial pool is refused", async () => {
    const r = await as("p3-a", Resources, { body: { code: "SPEC-1", name: "Spectrometer (synthetic)", kind: "instrument", unit: "hours", physicalRef: "lab-east/spec/serial-0001", institutionCode: "RCS" } });
    expect(r.status).toBe(201);
    res = r.json.id;
    expect((await as("p3-b", Resources, { body: { code: "SPEC-ALIAS", name: "Same spectrometer", kind: "instrument", unit: "hours", physicalRef: "lab-east/spec/serial-0001", institutionCode: "RCS" } })).json.error).toBe("physical_resource_already_registered");
    const inst = await q1<{ id: string }>(`select id from cx_institutions where code = 'RCS'`);
    await expect(q(`insert into cx_resources (code, name, kind, unit, physical_ref, institution_id, data_kind) values ('POOL-R','Pool','financial_pool','JPY','pool-r',$1,'real')`, [inst!.id])).rejects.toThrow(/check/);
  });
  it("no commitment without a verified certificate; never beyond verified capacity; idempotent", async () => {
    const body = (k: string, amount: number) => ({ body: { periodStart: period.toISOString(), amount, purpose: "Calibration run", idempotencyKey: k }, params: { id: res } });
    expect((await as("p3-a", Commits, body("k0", 1))).json.error).toBe("capacity_unverified");
    await as("p3-a", Certs, { params: { id: res }, body: { periodStart: new Date().toISOString(), periodEnd: new Date(Date.now() + 7 * 86_400_000).toISOString(), available: 10, verifiedBy: "Lab East steward", method: "Physical check of booking log", staleAfter: new Date(Date.now() + 3 * 86_400_000).toISOString() } });
    const a = await as("p3-a", Commits, body("k1", 6));
    expect(a.status).toBe(201);
    c1 = a.json.id;
    expect((await as("p3-a", Commits, body("k1", 6))).json.repeated).toBe(true);
    expect((await as("p3-b", Commits, body("k2", 5))).json.error).toBe("over_capacity");
    expect((await as("p3-b", Commits, body("k3", 4))).status).toBe(201);
  });
  it("a stale certificate blocks new commitments but existing ones can still be serviced", async () => {
    await q(`update cx_capacity_certificates set stale_after = now() - interval '1 minute' where resource_id = $1`, [res]);
    expect((await as("p3-b", Commits, { params: { id: res }, body: { periodStart: period.toISOString(), amount: 1, purpose: "x", idempotencyKey: "k4" } })).json.error).toBe("certificate_stale");
    expect((await as("p3-a", CommitOne, { params: { id: c1 }, body: { action: "release", note: "Run cancelled" } })).status).toBe(200);
  });
  it("rights are granted only by a collective decision; a suspension keeps a route and is lifted by someone else", async () => {
    const p = await adopted("new", "RIGHT-SPEC");
    expect((await as("p3-a", Rights, { params: { id: res }, body: { right: "stop", holder: "Lab East safety group", scope: "Unsafe runs", proposalId: p } })).status).toBe(201);
    const s = await as("p3-d", Susp, { params: { id: res }, body: { operation: "High-power mode", unsafeEvidence: "Interlock fault log", survivingRoute: "Low-power mode and appeals stay open", reviewInDays: 7 } });
    expect(s.status).toBe(201);
    expect((await as("p3-d", SuspOne, { params: { id: s.json.id }, body: { action: "lift", reason: "Fixed" } })).json.error).toBe("cannot_lift");
    expect((await as("p3-a", SuspOne, { params: { id: s.json.id }, body: { action: "lift", reason: "Interlock replaced and tested" } })).status).toBe(200);
  });
});

describe("§4 threshold studies", () => {
  it("findings belong to their kind's registers and to one study; RDT and CDT are read within one relation", async () => {
    const boundary = "Fictional Lab East assay line";
    const rdt = (await as("p3-a", Studies, { body: { kind: "RDT", title: "Assay cohort withdrawal", boundary, subject: "Assay technicians", horizon: "24 months" } })).json.id;
    const cdt = (await as("p3-a", Studies, { body: { kind: "CDT", title: "Provider withdrawal", boundary, subject: "Cloud provider relation", horizon: "24 months", scope: "local" } })).json.id;
    expect((await as("p3-a", Findings, { params: { id: cdt }, body: { register: "E", disposition: "supported", experiment: "x", evidence: "y" } })).json.error).toBe("register_not_in_kind");
    for (const r of ["T", "E", "I", "D"]) expect((await as("p3-a", Findings, { params: { id: rdt }, body: { register: r, disposition: "supported", experiment: "Matched withdrawal, constructed", evidence: "Model run 12" } })).status).toBe(201);
    await as("p3-a", Findings, { params: { id: cdt }, body: { register: "T", disposition: "supported", experiment: "Provider withdrawal, constructed", evidence: "Model run 13" } });
    await as("p3-a", Findings, { params: { id: cdt }, body: { register: "G", disposition: "not_observed", experiment: "No governance data" } });
    const all = (await as("p3-b", Studies)).json.studies;
    expect(all.find((s: { id: string }) => s.id === rdt).verdict.feasibility).toBe("established");
    expect(all.find((s: { id: string }) => s.id === cdt).verdict.feasibility).toBe("not_established");
    const pair = await as("p3-b", Studies, { path: `/api/x?rdt=${rdt}&cdt=${cdt}` });
    expect(pair.status).toBe(200);
  });
});

describe("§7 time dividend", () => {
  it("is private and does not count work moved to unpaid participants", async () => {
    for (const e of [
      { phase: "before", category: "oversight", bearer: "self", hours: 10 },
      { phase: "after", category: "oversight", bearer: "unpaid_participant", hours: 10 },
    ]) expect((await as("p3-a", Time, { body: { account: "Assay 2026", ...e } })).status).toBe(201);
    const mine = (await as("p3-a", Time)).json.accounts[0].result;
    expect(mine.shiftedToUnpaid).toBe(10);
    expect(mine.humanNecessaryReduction).toBe(0);
    expect((await as("p3-b", Time)).json.accounts).toEqual([]);
  });
});

describe("§9 expiry is a process, not an administrator switch", () => {
  let caseId = "", res = "";
  const go = (who: string, body: Record<string, unknown>) => as(who, ExpiryOne, { params: { id: caseId }, body });
  it("the institution's status cannot be changed directly, even in the database", async () => {
    await expect(q(`update cx_institutions set status = 'expired' where code = 'CSCS-ACCESS'`)).rejects.toThrow(/only through an expiry case/);
    await expect(q(`delete from cx_institutions where code = 'CSCS-ACCESS'`)).rejects.toThrow(/expire through an expiry case/);
  });
  it("opens a case that cannot advance without a collective decision, the objection window and the six criteria", async () => {
    res = (await as("p3-a", Resources, { body: { code: "ACCESS-DESK", name: "Housing support desk (synthetic)", kind: "facility", unit: "appointments", physicalRef: "access/desk-1", institutionCode: "CSCS-ACCESS" } })).json.id;
    await as("p3-a", Certs, { params: { id: res }, body: { periodStart: new Date().toISOString(), periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(), available: 5, verifiedBy: "Desk", method: "Roster", staleAfter: new Date(Date.now() + 30 * 86_400_000).toISOString() } });
    await as("p3-a", Commits, { params: { id: res }, body: { periodStart: new Date(Date.now() + 86_400_000).toISOString(), amount: 1, purpose: "Appointment", idempotencyKey: "desk-1" } });
    const r = await as("p3-b", Expiry, { body: { institutionCode: "CSCS-ACCESS", kind: "replace", successorDescription: "Municipal housing desk with appeal route", reason: "A public desk now offers the same support with an independent appeal." } });
    expect(r.status).toBe(201);
    caseId = r.json.id;
    const blocked = await go("p3-b", { action: "advance" });
    expect(blocked.status).toBe(409);
    expect(blocked.json.blockers).toEqual(expect.arrayContaining(["collective_decision_not_adopted", "objection_window_open", "criterion_unaddressed:basic_provision"]));
  });
  it("objections are resolved by someone other than their author and the proposer", async () => {
    const o = await go("p3-c", { action: "object", grounds: "Existing guarantees have no named successor" });
    expect((await go("p3-b", { action: "resolve_objection", objectionId: o.json.id, status: "dismissed", resolution: "x" })).json.error).toBe("proposer_cannot_resolve_objections");
    expect((await go("p3-c", { action: "resolve_objection", objectionId: o.json.id, status: "dismissed", resolution: "x" })).json.error).toBe("cannot_resolve");
    expect((await go("p3-d", { action: "resolve_objection", objectionId: o.json.id, status: "dismissed", resolution: "Guarantees are listed as obligations below" })).status).toBe(200);
  });
  it("moves to transition once decided; new commitments stop while existing ones are serviced", async () => {
    const criteria = Object.fromEntries(["basic_provision", "research_freedom", "independent_verification", "safe_refusal", "funded_obligations", "rule_revision_power"].map((c) => [c, { retained: true, how: `Successor keeps ${c}` }]));
    await go("p3-b", { action: "criteria", criteria });
    await go("p3-b", { action: "link_proposal", proposalId: await adopted("retire", "CSCS-ACCESS") });
    await tx(async (c) => {
      await c.query(`update cx_expiry_cases set created_at = now() - interval '40 days', objection_until = now() - interval '1 day' where id = $1`, [caseId]);
      await record(c, "cx_expiry_case", caseId);
    });
    expect((await go("p3-b", { action: "advance" })).json.status).toBe("transition");
    expect((await as("p3-a", Commits, { params: { id: res }, body: { periodStart: new Date(Date.now() + 86_400_000).toISOString(), amount: 1, purpose: "New", idempotencyKey: "desk-2" } })).json.error).toBe("institution_not_operating");
  });
  it("run-off needs inventory, retention, funding and an independent recourse test before transfer", async () => {
    expect((await go("p3-b", { action: "advance" })).json.blockers).toEqual(expect.arrayContaining(["obligation_inventory_missing", "record_retention_plan_missing", "recourse_untested_before_transfer", "runoff_unfunded"]));
    const ob = (await go("p3-b", { action: "obligation", kind: "guarantee", description: "Two open synthetic guarantees", holder: "Beneficiaries of G-1, G-2" })).json.id;
    await go("p3-b", { action: "declare_obligations" });
    await go("p3-b", { action: "retention", recordClass: "Appeal records", permissionBasis: "Consent and legal hold", custodian: "Successor desk", retainUntil: new Date(Date.now() + 3e10).toISOString() });
    await go("p3-b", { action: "runoff", funding: "Reserved staff time (non-monetary, synthetic)", until: new Date(Date.now() + 60 * 86_400_000).toISOString() });
    expect((await go("p3-b", { action: "recourse_test", phase: "before", channel: "Appeal form", worked: true, note: "x" })).json.error).toBe("tester_must_be_independent");
    await go("p3-d", { action: "recourse_test", phase: "before", channel: "Appeal form", worked: true, note: "Test appeal answered in 3 days" });
    expect((await go("p3-b", { action: "advance" })).json.status).toBe("run_off");
    // Completion needs every obligation settled with the holder's acceptance, and recourse during and after.
    expect((await go("p3-b", { action: "resolve_obligation", obligationId: ob, status: "replaced_equivalent", resolution: "Successor guarantees" })).json.error).toBe("holder_must_accept_replacement");
    expect((await go("p3-b", { action: "advance" })).json.blockers).toEqual(expect.arrayContaining(["obligations_outstanding", "recourse_untested_during_transfer", "recourse_untested_after_transfer"]));
    await go("p3-b", { action: "resolve_obligation", obligationId: ob, status: "replaced_equivalent", resolution: "Successor guarantees with same scope", holderAccepted: true });
    await go("p3-c", { action: "recourse_test", phase: "during", channel: "Appeal form", worked: true, note: "Answered" });
    await go("p3-c", { action: "recourse_test", phase: "after", channel: "Successor appeal", worked: true, note: "Answered" });
    expect((await go("p3-b", { action: "advance" })).json.status).toBe("completed");
    expect((await q1<{ status: string }>(`select status from cx_institutions where code = 'CSCS-ACCESS'`))!.status).toBe("replaced");
  });
});

describe("§8 gates", () => {
  it("met needs evidence; a mandatory failure restricts operation whatever else is met", async () => {
    expect((await as("p3-a", Gates, { body: { institutionCode: "RCS", gate: "science", status: "met", finding: "x", uncertainty: "y" } })).status).toBe(422);
    await as("p3-a", Gates, { body: { institutionCode: "RCS", gate: "science", status: "met", finding: "Replication floor met (synthetic)", uncertainty: "Small panel", evidence: "Run log" } });
    await as("p3-a", Gates, { body: { institutionCode: "RCS", gate: "authority", status: "not_met", finding: "No independent reviewer available", uncertainty: "None" } });
    const g = (await as("p3-b", Gates, { path: "/api/x?institution=RCS" })).json;
    expect(g.summary.operation).toBe("restricted_or_suspended");
  });
  it("every ledgered constitution record verifies", async () => {
    const r = await verifyLedger();
    expect(r.chainIntact).toBe(true);
    expect(r.mismatches).toEqual([]);
  });
});
