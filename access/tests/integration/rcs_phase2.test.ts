import { beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { call, loginCookie, makeUser, q, q1 } from "./helpers";
import { tx } from "@/lib/db";
import { insertFoundingRule } from "@/lib/rcs/governance";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Me from "@/app/api/v1/rcs/me/route";
import * as Works from "@/app/api/v1/rcs/works/route";
import * as CheckHash from "@/app/api/v1/rcs/works/[id]/check-hash/route";
import * as Contribs from "@/app/api/v1/rcs/works/[id]/contributions/route";
import * as ContribOne from "@/app/api/v1/rcs/contributions/[id]/route";
import * as Evidence from "@/app/api/v1/rcs/works/[id]/evidence/route";
import * as Facets from "@/app/api/v1/rcs/evidence/[id]/facets/route";
import * as Entities from "@/app/api/v1/rcs/entities/route";
import * as Attr from "@/app/api/v1/rcs/works/[id]/attributions/route";
import * as RelClaims from "@/app/api/v1/rcs/works/[id]/relation-claims/route";
import * as Requests from "@/app/api/v1/rcs/requests/route";
import * as Verify from "@/app/api/v1/rcs/requests/[id]/verifications/route";
import * as Measures from "@/app/api/v1/rcs/me/measurements/route";
import * as Ledger from "@/app/api/v1/rcs/ledger/verify/route";
import * as Proposals from "@/app/api/v1/rcs/proposals/route";
import * as ProposalOne from "@/app/api/v1/rcs/proposals/[id]/route";
import * as Votes from "@/app/api/v1/rcs/proposals/[id]/votes/route";
import * as Params from "@/app/api/v1/rcs/params/route";
import * as Opps from "@/app/api/v1/rcs/opportunities/route";
import * as OppJoin from "@/app/api/v1/rcs/opportunities/[id]/join/route";
import * as PartOne from "@/app/api/v1/rcs/participations/[id]/route";
import * as Guarantees from "@/app/api/v1/rcs/guarantees/route";
import * as Pledges from "@/app/api/v1/rcs/guarantees/[id]/pledges/route";
import * as PledgeWithdraw from "@/app/api/v1/rcs/pledges/[id]/withdraw/route";
import * as Audits from "@/app/api/v1/rcs/audits/route";
import * as AuditOne from "@/app/api/v1/rcs/audits/[id]/route";
import * as AuditReviewers from "@/app/api/v1/rcs/audits/[id]/reviewers/route";
import * as AuditItems from "@/app/api/v1/rcs/audits/[id]/items/route";
import * as Rdt from "@/app/api/v1/rcs/rdt/route";
import * as RdtOf from "@/app/api/v1/rcs/rdt/[handle]/route";
import * as Invites from "@/app/api/v1/rcs/invitations/route";
import * as Transparency from "@/app/api/v1/rcs/transparency/route";
import * as Sims from "@/app/api/v1/rcs/simulations/route";

// Fictional researchers and institutions. These tests check the software's rules; they detect no real
// misconduct and say nothing about the social effect of any institution.
const PW = "rcs-phase2-password";
const ck: Record<string, string> = {};
const pid: Record<string, string> = {};
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
type Opts = NonNullable<Parameters<typeof call>[1]>;
const callM = (mod: Record<string, unknown>, opts: Opts = {}) => {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
};
const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });

async function member(handle: string, affiliation: string | null, ageDays = 60, inviteCode?: string) {
  const r = await callM(Signup, { body: { email: `${handle}@p2.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation, inviteCode } });
  if (r.status !== 201) return r;
  pid[handle] = r.json.profileId;
  await q(`update rcs_profiles set created_at = now() - ($2 || ' days')::interval where id = $1`, [pid[handle], String(ageDays)]);
  const login = await callM(Login, { body: { email: `${handle}@p2.test`, password: PW } });
  ck[handle] = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
  return r;
}

let work = "", work2 = "", instrument = "", ai = "", cellLine = "";

beforeAll(async () => {
  await member("p2-ana", "Lab North");
  await member("p2-bo", "Lab South");
  await member("p2-cy", "Lab East");
  await member("p2-di", null);
  await member("p2-ed", "Lab North");
  await member("p2-fi", "Lab West");
  await member("p2-gu", "Lab South");
  await member("p2-hy", "Lab East");
  await member("p2-new", null, 1);
  await makeUser("ops2@p2.test", "platform_admin", null);
  ck.ops = await loginCookie(Login.POST, "ops2@p2.test");
  await tx(async (c) => {
    await insertFoundingRule(c, { code: "GUAR-1", title: "Collective guarantees", body: "Two guarantors from two groups.", expiresInDays: 365, params: { guaranteeMinGuarantors: 2, guaranteeMinGroups: 2, guarantorMaxActivePledges: 3 } });
    await insertFoundingRule(c, { code: "OPP-1", title: "Opportunities", body: "Pauses hold a place for 90 days.", expiresInDays: 365, params: { pauseHoldDays: 90 } });
    await insertFoundingRule(c, { code: "AUDIT-1", title: "Utilization audits", body: "Two independent reviewers.", expiresInDays: 365, params: { auditMinReviewers: 2 } });
  });
  work = (await as("p2-ana", Works, { body: { kind: "experimental_result", title: "Fictional assay result", visibility: "members", version: { sha256: sha("assay v1") } } })).json.id;
  work2 = (await as("p2-bo", Works, { body: { kind: "paper", title: "Fictional later paper", visibility: "members" } })).json.id;
  instrument = (await as("p2-ana", Entities, { body: { kind: "instrument", name: "Fictional cryo-microscope" } })).json.id;
  ai = (await as("p2-ana", Entities, { body: { kind: "ai_system", name: "Fictional model P2" } })).json.id;
  cellLine = (await as("p2-ana", Entities, { body: { kind: "biological_substrate", name: "Fictional cell line X" } })).json.id;
});

async function supportedBy(target: { workId: string; targetType: string; targetId: string }, verifiers: string[], requester = "p2-ana", outcome = "supports") {
  const req = (await as(requester, Requests, { body: { ...target, kind: "authenticity", question: "Is this claim supported?" } })).json.id;
  for (const v of verifiers) await as(v, Verify, { params: { id: req }, body: { outcome, method: "Checked the cited records", coiDeclared: false } });
  return req;
}

describe("non-human contribution and six separate relations", () => {
  let causalAi = "";
  it("records causal contributions by an instrument, an AI system and a cell line without creating any other relation", async () => {
    for (const e of [instrument, ai, cellLine]) {
      const r = await as("p2-ana", Attr, { params: { id: work }, body: { relation: "causal", holderEntityId: e, description: "Produced the measurements", basis: "Instrument log and run records", msoiInterval: "MS5" } });
      expect(r.status).toBe(201);
      if (e === ai) causalAi = r.json.id;
    }
    const all = (await as("p2-ana", Attr, { params: { id: work } })).json.attributions;
    expect(all.map((a: { relation: string }) => a.relation)).toEqual(["causal", "causal", "causal"]);
  });
  it("authorship, responsibility, ownership and entitlement need the rule they rest on", async () => {
    for (const relation of ["legal_authorship", "responsibility", "ownership", "economic_entitlement"]) {
      expect((await as("p2-ana", Attr, { params: { id: work }, body: { relation, holderEntityId: ai, description: "x", basis: "x" } })).status).toBe(400);
    }
    const ok = await as("p2-ana", Attr, { params: { id: work }, body: { relation: "ownership", holderLabel: "Fictional University", description: "Owns the data", basis: "Data agreement", ruleReference: "Fictional data agreement §4" } });
    expect(ok.status).toBe(201);
  });
  it("a non-owner can only record relations they hold themselves", async () => {
    expect((await as("p2-bo", Attr, { params: { id: work }, body: { relation: "epistemic", holderHandle: "p2-cy", description: "x", basis: "x" } })).status).toBe(403);
    expect((await as("p2-bo", Attr, { params: { id: work }, body: { relation: "epistemic", holderHandle: "p2-bo", description: "Interpreted the result", basis: "Comments in the lab notebook" } })).status).toBe(201);
  });
  it("verifying the AI system's causal contribution leaves every other relation unverified", async () => {
    await supportedBy({ workId: work, targetType: "attribution", targetId: causalAi }, ["p2-cy", "p2-fi"]);
    const all = (await as("p2-ana", Attr, { params: { id: work } })).json.attributions;
    expect(all.find((a: { id: string }) => a.id === causalAi).verification).toBe("supported");
    for (const a of all.filter((x: { id: string }) => x.id !== causalAi)) expect(a.verification).toBe("claimed");
    expect(all.some((a: { relation: string; holder_entity_id: string }) => a.relation !== "causal" && a.holder_entity_id === ai)).toBe(false);
  });
});

describe("similarity, access, use and independent discovery are separate claims", () => {
  it("a supported similarity claim does not make use, access or priority supported", async () => {
    const sim = (await as("p2-ana", RelClaims, { params: { id: work }, body: { toWorkId: work2, aspect: "similarity", basis: "Same figure layout and values" } })).json.id;
    await as("p2-ana", RelClaims, { params: { id: work }, body: { toWorkId: work2, aspect: "actual_use", basis: "Suspected" } });
    await as("p2-ana", RelClaims, { params: { id: work }, body: { toWorkId: work2, aspect: "independent_discovery", basis: "Could be parallel work" } });
    await supportedBy({ workId: work, targetType: "relation_claim", targetId: sim }, ["p2-cy", "p2-fi"]);
    const claims = (await as("p2-bo", RelClaims, { params: { id: work2 } })).json.claims;
    expect(claims.find((c: { aspect: string }) => c.aspect === "similarity").verification).toBe("supported");
    expect(claims.find((c: { aspect: string }) => c.aspect === "actual_use").verification).toBe("claimed");
    expect(claims.find((c: { aspect: string }) => c.aspect === "independent_discovery").verification).toBe("claimed");
  });
});

describe("evidence: hash, holding, match, time and authorship are distinct", () => {
  it("never shows an unverified independent timestamp as verified", async () => {
    const e = await as("p2-ana", Evidence, { params: { id: work }, body: { evidenceClass: "original", kind: "timestamp_proof", description: "Timestamp of the raw data", sha256: sha("assay v1"), acquisitionPath: "Lab server export", tsAuthority: "Fictional TSA", tsValue: "2026-01-01T00:00:00Z", tsToken: "TOKEN", visibility: "members" } });
    expect(e.status).toBe(201);
    let f = (await as("p2-bo", Facets, { params: { id: e.json.id } })).json.facets;
    const get = (k: string) => f.find((x: { facet: string }) => x.facet === k);
    expect(get("independent_timestamp").state).toBe("asserted_not_verified");
    expect(get("match_with_original").state).toBe("matches_registered_version");
    expect(get("possession").state).toBe("not_shown");
    expect(get("authorship").state).toBe("not_established");
    expect((await q1<{ ts_checked: boolean }>(`select ts_checked from rcs_evidence where id = $1`, [e.json.id]))!.ts_checked).toBe(false);
    await as("p2-ana", CheckHash, { params: { id: work }, body: { sha256: sha("assay v1") } });
    f = (await as("p2-bo", Facets, { params: { id: e.json.id } })).json.facets;
    expect(get("possession").state).toBe("shown_at_check");
    expect(get("authorship").state).toBe("not_established");
  });
});

describe("individual measurements", () => {
  it("are stored with subject, method, period and basis, never combined", async () => {
    const r = await as("p2-cy", Measures, { body: {} });
    expect(r.status).toBe(201);
    for (const m of r.json.measurements) {
      expect(m.method.length).toBeGreaterThan(20);
      expect(new Date(m.periodEnd) > new Date(m.periodStart)).toBe(true);
      expect(Array.isArray(m.basis)).toBe(true);
    }
    const given = r.json.measurements.find((m: { metric: string }) => m.metric === "independent_verifications_given");
    expect(given.value).toBeGreaterThanOrEqual(2);
    // No reproduction requests on cy's works: not measured (null), not zero.
    expect(r.json.measurements.find((m: { metric: string }) => m.metric === "reproduction_support_ratio").value).toBeNull();
    expect(Object.keys(r.json)).toEqual(["measurements"]);
    expect((await as("p2-cy", Measures)).json.history.length).toBe(5);
  });
});

describe("rule governance changes what the application does, prospectively", () => {
  let prop = "", gBefore = "";
  it("refuses parameter values beyond the fixed floors, and parameters of other rules", async () => {
    const low = await as("p2-bo", Proposals, { body: { kind: "amend", targetCode: "GUAR-1", title: "One guarantor", proposedBody: "One guarantor is enough.", reason: "Speed", impactAssessment: "Less protection", proposedParams: { guaranteeMinGuarantors: 1 } } });
    expect(low.status).toBe(422);
    expect(low.json.error).toBe("params_out_of_bounds");
    const other = await as("p2-bo", Proposals, { body: { kind: "amend", targetCode: "GUAR-1", title: "x", proposedBody: "x", reason: "x", impactAssessment: "x", proposedParams: { supportedMinVerifiers: 3 } } });
    expect(other.status).toBe(422);
  });
  it("shows before and after, and applies a trial version only to records opened after it", async () => {
    gBefore = (await as("p2-di", Guarantees, { body: { kind: "endorsement", purpose: "Instrument time", scope: "Guarantors review the data plan; no money involved", days: 90 } })).json.id;
    const r = await as("p2-bo", Proposals, { body: { kind: "amend", targetCode: "GUAR-1", title: "Three guarantors", proposedBody: "Three guarantors from two groups.", reason: "Spread the burden", impactAssessment: "Harder to obtain a guarantee", proposedParams: { guaranteeMinGuarantors: 3 } } });
    expect(r.status).toBe(201);
    prop = r.json.id;
    const d = await callM(ProposalOne, { params: { id: prop } });
    expect(d.json.changes).toEqual([{ key: "guaranteeMinGuarantors", before: 2, after: 3 }]);
    expect(d.json.appliesTo).toMatch(/keep the values they were opened under/);
    for (const m of ["p2-bo", "p2-cy", "p2-di", "p2-fi", "p2-ana"]) await as(m, Votes, { params: { id: prop }, body: { choice: "yes" } });
    await q(`update rcs_proposals set deliberation_ends_at = now() - interval '1 minute' where id = $1`, [prop]);
    const t = await as("p2-hy", ProposalOne, { params: { id: prop }, body: { action: "tally" } });
    expect(t.json.status).toBe("trial");
    const p = (await callM(Params)).json;
    expect(p.values.guaranteeMinGuarantors).toBe(3);
    expect(p.sources.guaranteeMinGuarantors).toBe("GUAR-1:trial");
    // The guarantee opened before the trial keeps needing two; a new one needs three.
    const gAfter = (await as("p2-hy", Guarantees, { body: { kind: "endorsement", purpose: "Compute", scope: "No money involved", days: 60 } })).json.id;
    const list = (await as("p2-di", Guarantees)).json.guarantees;
    expect(list.find((g: { id: string }) => g.id === gBefore).required.guarantors).toBe(2);
    expect(list.find((g: { id: string }) => g.id === gAfter).required.guarantors).toBe(3);
  });
  it("a reverted trial stops applying", async () => {
    await q(`update rcs_proposals set trial_until = now() - interval '1 minute' where id = $1`, [prop]);
    const t = await as("p2-hy", ProposalOne, { params: { id: prop }, body: { action: "tally" } });
    expect(t.json.status).toBe("reverted"); // no confirmation votes
    expect((await callM(Params)).json.values.guaranteeMinGuarantors).toBe(2);
  });
});

describe("collective credit guarantee (non-monetary)", () => {
  let g = "", pAna = "", pEd = "";
  it("cannot be self-guaranteed and is not effective with one group", async () => {
    g = (await as("p2-gu", Guarantees, { body: { kind: "verification_support", purpose: "Access to the fictional beamline", scope: "Guarantors check the safety plan with the beneficiary; no money involved", days: 120 } })).json.id;
    expect((await as("p2-gu", Pledges, { params: { id: g }, body: { commitment: "me" } })).json.error).toBe("self_guarantee");
    pAna = (await as("p2-ana", Pledges, { params: { id: g }, body: { commitment: "Review the plan monthly", hoursPerMonth: 2 } })).json.id;
    pEd = (await as("p2-ed", Pledges, { params: { id: g }, body: { commitment: "Co-review", hoursPerMonth: 2 } })).json.id;
    const st = (await as("p2-gu", Guarantees)).json.guarantees.find((x: { id: string }) => x.id === g);
    expect(st.state).toBe("insufficient"); // two guarantors, both Lab North
  });
  it("becomes effective with a second group; a withdrawal gives notice and a replacement restores it", async () => {
    await as("p2-cy", Pledges, { params: { id: g }, body: { commitment: "Safety review" } });
    let st = (await as("p2-gu", Guarantees)).json.guarantees.find((x: { id: string }) => x.id === g);
    expect(st.state).toBe("effective");
    await as("p2-ana", PledgeWithdraw, { params: { id: pAna }, body: { reason: "Moving abroad" } });
    st = (await as("p2-gu", Guarantees)).json.guarantees.find((x: { id: string }) => x.id === g);
    expect(st.state).toBe("effective"); // still effective during notice: ed (North) + cy (East)
    await as("p2-ed", PledgeWithdraw, { params: { id: pEd }, body: { reason: "Leave" } });
    st = (await as("p2-gu", Guarantees)).json.guarantees.find((x: { id: string }) => x.id === g);
    expect(st.state).toBe("needs_replacement");
    expect((await as("p2-fi", Pledges, { params: { id: g }, body: { commitment: "Replace ed", replacesId: pEd } })).status).toBe(201);
    st = (await as("p2-gu", Guarantees)).json.guarantees.find((x: { id: string }) => x.id === g);
    expect(st.state).toBe("effective"); // after ana's notice ends: cy (East) + fi (West)
  });
  it("has no amount, fee or currency anywhere in its tables", async () => {
    const cols = await q<{ column_name: string }>(`select column_name from information_schema.columns where table_name in ('rcs_guarantees','rcs_guarantee_pledges')`);
    expect(cols.map((c) => c.column_name).filter((c) => /amount|fee|currency|price|money|yen|usd/.test(c))).toEqual([]);
  });
  it("flags reciprocal guarantees and caps how many a guarantor carries", async () => {
    const gc = (await as("p2-cy", Guarantees, { body: { kind: "endorsement", purpose: "x", scope: "No money involved", days: 30 } })).json.id;
    const recip = await as("p2-gu", Pledges, { params: { id: gc }, body: { commitment: "Back for cy" } });
    expect(recip.json.independenceIssues).toContain("reciprocal_guarantee");
    for (let i = 0; i < 2; i++) {
      const gx = (await as("p2-hy", Guarantees, { body: { kind: "endorsement", purpose: `p${i}`, scope: "No money involved", days: 30 } })).json.id;
      await as("p2-fi", Pledges, { params: { id: gx }, body: { commitment: "ok" } });
    }
    const gy = (await as("p2-di", Guarantees, { body: { kind: "endorsement", purpose: "y", scope: "No money involved", days: 30 } })).json.id;
    const over = await as("p2-fi", Pledges, { params: { id: gy }, body: { commitment: "one too many" } });
    expect(over.json.error).toBe("pledge_limit");
  });
});

describe("research opportunity preservation", () => {
  let opp = "", part = "";
  it("separates formal eligibility from actual availability and offers other paths", async () => {
    opp = (await as("p2-bo", Opps, { body: { kind: "instrument_time", title: "Fictional beamline slot", description: "Two days", capacity: 1, requiredStates: ["reproducibility"], accessConditions: "On site in a fictional city", closesAt: new Date(Date.now() + 30 * 86400000).toISOString() } })).json.id;
    const o = (await as("p2-di", Opps)).json.opportunities.find((x: { id: string }) => x.id === opp);
    expect(o.formal.eligible).toBe(false);
    expect(o.actual.available).toBe(true);
    const r = await as("p2-di", OppJoin, { params: { id: opp }, body: { path: "eligibility" } });
    expect(r.json.error).toBe("criteria_not_met");
    expect(r.json.otherPaths).toEqual({ guarantee: true, assistance: true });
  });
  it("lets a researcher in through human assistance; the place is then unavailable to others", async () => {
    const j = await as("p2-di", OppJoin, { params: { id: opp }, body: { path: "assistance", assistantHandle: "p2-hy" } });
    expect(j.status).toBe(201);
    part = j.json.id;
    expect((await as("p2-cy", OppJoin, { params: { id: opp }, body: { path: "assistance", assistantHandle: "p2-hy" } })).json.error).toBe("not_available");
  });
  it("pause keeps the place, resume returns, leave and rejoin are recorded", async () => {
    await as("p2-di", PartOne, { params: { id: part }, body: { action: "activate" } });
    const p = await as("p2-di", PartOne, { params: { id: part }, body: { action: "pause", note: "Care leave" } });
    expect(p.json.status).toBe("paused");
    expect((await as("p2-cy", OppJoin, { params: { id: opp }, body: { path: "assistance", assistantHandle: "p2-hy" } })).json.error).toBe("not_available");
    expect((await as("p2-di", PartOne, { params: { id: part }, body: { action: "resume" } })).json.status).toBe("active");
    expect((await as("p2-di", PartOne, { params: { id: part }, body: { action: "leave" } })).json.status).toBe("left");
    expect((await as("p2-di", OppJoin, { params: { id: opp }, body: { path: "assistance", assistantHandle: "p2-hy" } })).status).toBe(201);
    const ev = await q<{ to_status: string }>(`select to_status from rcs_participation_events where participation_id = $1 order by id`, [part]);
    expect(ev.map((e) => e.to_status)).toEqual(["reserved", "active", "paused", "active", "left", "reserved"]);
  });
  it("a lapsed reservation frees the place without erasing the record", async () => {
    await q(`update rcs_participations set hold_until = now() - interval '1 minute' where id = $1`, [part]);
    const o = (await as("p2-di", Opps)).json.opportunities.find((x: { id: string }) => x.id === opp);
    expect(o.mine.effective).toBe("reservation_lapsed");
    expect(o.actual.placesLeft).toBe(1);
  });
  it("joining through an effective guarantee works; credit expiry does not remove a held place or past contributions", async () => {
    const opp2 = (await as("p2-bo", Opps, { body: { kind: "compute", title: "Fictional GPU hours", description: "x", capacity: 5, requiredStates: ["contribution_verification"], closesAt: new Date(Date.now() + 30 * 86400000).toISOString() } })).json.id;
    const g = (await as("p2-hy", Guarantees, { body: { kind: "resource", opportunityId: opp2, purpose: "GPU hours", scope: "Guarantors help with the job setup; no money", days: 60 } })).json.id;
    // cy shares hy's lab, so cy's pledge would be recorded but not counted; bo and ana are from other labs.
    expect((await as("p2-cy", Pledges, { params: { id: g }, body: { commitment: "Setup help" } })).json.independenceIssues).toContain("shared_affiliation");
    await as("p2-bo", Pledges, { params: { id: g }, body: { commitment: "Setup help" } });
    await as("p2-ana", Pledges, { params: { id: g }, body: { commitment: "Review" } });
    const j = await as("p2-hy", OppJoin, { params: { id: opp2 }, body: { path: "guarantee", guaranteeId: g } });
    expect(j.status).toBe(201);
    await as("p2-hy", PartOne, { params: { id: j.json.id }, body: { action: "activate" } });
    // Push every basis of hy's credit far into the past: states expire, the place and the records stay.
    await q(`update rcs_verifications set created_at = now() - interval '5 years' where verifier_id = $1`, [pid["p2-hy"]]);
    const o = (await as("p2-hy", Opps)).json.opportunities.find((x: { id: string }) => x.id === opp2);
    expect(o.mine.effective).toBe("active");
  });
});

describe("research utilization audit", () => {
  let a = "", finding = "";
  it("a draft claim is private to the claimant, including from the respondent", async () => {
    a = (await as("p2-ana", Audits, { body: { workId: work, concern: "uncredited_use", respondentHandle: "p2-bo", summary: "My assay values appear in a later paper without credit (fictional).", ghostConditions: ["productive_integration", "return_deficit"] } })).json.id;
    expect((await as("p2-bo", AuditOne, { params: { id: a } })).status).toBe(404);
    expect((await as("p2-cy", AuditOne, { params: { id: a } })).status).toBe(404);
    expect((await as("ops", AuditOne, { params: { id: a } })).status).toBe(403);
    expect((await as("p2-cy", AuditReviewers, { params: { id: a }, body: { coiDeclared: false } })).status).toBe(404);
  });
  it("starting review lets the respondent and reviewers in; parties, new accounts and linked members cannot count", async () => {
    await as("p2-ana", Evidence, { params: { id: work }, body: { evidenceClass: "original", kind: "experiment_log", description: "Raw log", acquisitionPath: "Lab server", visibility: "private" } });
    await as("p2-ana", AuditItems, { params: { id: a }, body: { kind: "evidence", body: "Raw log hash and dates (fictional)" } });
    expect((await as("p2-ana", AuditOne, { params: { id: a }, body: { action: "start_review" } })).json.status).toBe("under_review");
    expect((await as("p2-bo", AuditOne, { params: { id: a } })).json.role).toBe("respondent");
    expect((await as("p2-bo", AuditReviewers, { params: { id: a }, body: { coiDeclared: false } })).json.error).toBe("party_cannot_review");
    expect((await as("p2-new", AuditReviewers, { params: { id: a }, body: { coiDeclared: false } })).json.error).toBe("account_too_new");
    const ed = await as("p2-ed", AuditReviewers, { params: { id: a }, body: { coiDeclared: false } });
    expect(ed.json.independenceIssues).toContain("claimant:shared_affiliation");
    expect((await as("p2-cy", AuditReviewers, { params: { id: a }, body: { coiDeclared: false } })).json.independent).toBe(true);
  });
  it("only reviewers record findings; findings are per aspect with an evidence level; nobody records a verdict", async () => {
    expect((await as("p2-ana", AuditItems, { params: { id: a }, body: { kind: "finding", aspect: "actual_use", findingStatus: "supported", evidenceLevel: "A_documented", body: "x" } })).json.error).toBe("not_allowed_for_role");
    expect((await as("p2-cy", AuditItems, { params: { id: a }, body: { kind: "finding", body: "misconduct" } })).status).toBe(400);
    const f = await as("p2-cy", AuditItems, { params: { id: a }, body: { kind: "finding", aspect: "similarity", findingStatus: "supported", evidenceLevel: "A_documented", body: "Values match to three decimals" } });
    expect(f.status).toBe(201);
    finding = f.json.id;
    await as("p2-cy", AuditItems, { params: { id: a }, body: { kind: "finding", aspect: "actual_use", findingStatus: "unresolved", evidenceLevel: "C_withheld", body: "Access to the data cannot be established from the record" } });
    const cols = await q<{ column_name: string }>(`select column_name from information_schema.columns where table_name like 'rcs_audit%'`);
    expect(cols.map((c) => c.column_name).filter((c) => /verdict|guilt|misconduct|culpab/.test(c))).toEqual([]);
  });
  it("publication waits for consent, two independent groups, the respondent and objections", async () => {
    let pub = await as("p2-cy", AuditOne, { params: { id: a }, body: { action: "publish" } });
    expect(pub.json.error).toBe("publication_conditions_unmet");
    await as("p2-ana", AuditOne, { params: { id: a }, body: { action: "consent_publication" } });
    expect((await as("p2-fi", AuditReviewers, { params: { id: a }, body: { coiDeclared: false } })).json.independent).toBe(true);
    await as("p2-fi", AuditItems, { params: { id: a }, body: { kind: "finding", aspect: "similarity", findingStatus: "supported", evidenceLevel: "A_documented", body: "Same values" } });
    const obj = await as("p2-bo", AuditItems, { params: { id: a }, body: { kind: "objection", body: "Values come from a shared public dataset", respondsTo: finding } });
    expect(obj.status).toBe(201);
    pub = await as("p2-fi", AuditOne, { params: { id: a }, body: { action: "publish" } });
    expect(pub.json.checks.find((c: { check: string }) => c.check === "no_open_objections").passed).toBe(false);
    expect((await as("p2-cy", AuditItems, { params: { id: a }, body: { kind: "objection_decision", body: "self", respondsTo: obj.json.id } })).json.error).toBe("resolver_not_independent");
    await as("p2-fi", AuditItems, { params: { id: a }, body: { kind: "objection_decision", body: "The shared dataset does not contain these values", respondsTo: obj.json.id } });
    pub = await as("p2-fi", AuditOne, { params: { id: a }, body: { action: "publish" } });
    expect(pub.json.status).toBe("published");
  });
  it("other members see aspect findings, not evidence, and no verdict", async () => {
    const d = (await as("p2-hy", AuditOne, { params: { id: a } })).json;
    expect(d.role).toBe("member");
    expect(d.items.some((i: { kind: string }) => i.kind === "evidence")).toBe(false);
    expect(d.aspects.similarity.agreed).toBe("supported");
    expect(d.aspects.actual_use.agreed).toBeNull(); // one reviewer, unresolved: no agreement
  });
  it("a non-member respondent is never named in a published audit", async () => {
    const b = (await as("p2-ana", Audits, { body: { concern: "contribution_erasure", respondentLabel: "Fictional Corp", summary: "My annotations were used without attribution (fictional)." } })).json.id;
    await as("p2-ana", AuditOne, { params: { id: b }, body: { action: "start_review" } });
    await as("p2-ana", AuditOne, { params: { id: b }, body: { action: "consent_publication" } });
    for (const r of ["p2-cy", "p2-fi"]) {
      await as(r, AuditReviewers, { params: { id: b }, body: { coiDeclared: false } });
      await as(r, AuditItems, { params: { id: b }, body: { kind: "finding", aspect: "attribution", findingStatus: "not_observed", evidenceLevel: "B_structural_inference", body: "No attribution found in the public terms" } });
    }
    expect((await as("p2-cy", AuditOne, { params: { id: b }, body: { action: "publish" } })).json.status).toBe("published");
    const d = (await as("p2-hy", AuditOne, { params: { id: b } })).json;
    expect(d.audit.respondent_label).toBeNull();
    expect(d.audit.respondentNote).toMatch(/not shown/);
  });
  it("audit items cannot be edited in the database", async () => {
    await expect(q(`update rcs_audit_items set body = 'changed' where id = $1`, [finding])).rejects.toThrow(/append-only/);
  });
});

describe("researcher discard threshold", () => {
  it("substitutability and economic incentive do not establish exclusion", async () => {
    await as("p2-gu", Rdt, { body: { axis: "technical_substitutability", context: "Image annotation tasks", status: "supported", evidenceLevel: "B_structural_inference", description: "A fictional model performs the annotation" } });
    await as("p2-gu", Rdt, { body: { axis: "economic_incentive", context: "Image annotation tasks", institution: "Fictional Institute", status: "supported", evidenceLevel: "A_documented", description: "Budget memo prefers the model (fictional)" } });
    const v = (await as("p2-gu", Rdt)).json;
    expect(v.axes.technical_substitutability.status).toBe("supported");
    expect(v.axes.actual_exclusion.status).toBe("not_observed");
    expect(v.axes.actual_exclusion.exclusionEstablished).toBe(false);
  });
  it("an exclusion counts only as a documented, dated event", async () => {
    expect((await as("p2-gu", Rdt, { body: { axis: "actual_exclusion", context: "Lab access", status: "supported", evidenceLevel: "B_structural_inference", description: "Probably excluded" } })).status).toBe(400);
    await as("p2-gu", Rdt, { body: { axis: "actual_exclusion", context: "Lab access", institution: "Fictional Institute", status: "supported", evidenceLevel: "A_documented", occurredAt: "2026-11-01T00:00:00Z", statedReason: "Budget", description: "Access card deactivated (fictional)" } });
    expect((await as("p2-gu", Rdt)).json.axes.actual_exclusion.exclusionEstablished).toBe(true);
  });
  it("private RDT records are not visible to other members", async () => {
    expect((await as("p2-cy", RdtOf, { params: { handle: "p2-gu" } })).status).toBe(404);
  });
});

describe("security", () => {
  it("invitation-only signup: code required, single use, issued by established members within a limit", async () => {
    process.env.RCS_SIGNUP = "invite";
    try {
      expect((await member("p2-x1", null)).json?.error).toBe("invitation_required");
      expect((await as("p2-new", Invites, { body: {} })).json.error).toBe("account_too_new");
      const inv = await as("p2-ana", Invites, { body: { note: "for x1" } });
      expect(inv.status).toBe(201);
      expect((await q1<{ n: number }>(`select count(*)::int n from rcs_invitations where code_hash = $1`, [inv.json.code]))!.n).toBe(0); // only the hash is stored
      expect((await member("p2-x1", null, 60, inv.json.code)).status).toBe(201);
      expect((await q1<{ invited_by: string }>(`select invited_by from rcs_profiles where id = $1`, [pid["p2-x1"]]))!.invited_by).toBe(pid["p2-ana"]);
      expect((await member("p2-x2", null, 60, inv.json.code)).json?.error).toBe("invitation_invalid");
      await as("p2-ana", Invites, { body: {} });
      await as("p2-ana", Invites, { body: {} });
      expect((await as("p2-ana", Invites, { body: {} })).status).toBe(429);
    } finally {
      process.env.RCS_SIGNUP = "open";
    }
  });
  it("an invitation link makes a verification between inviter and invitee not independent", async () => {
    const w = (await as("p2-x1", Works, { body: { kind: "dataset", title: "Fictional dataset", visibility: "members" } })).json.id;
    const req = (await as("p2-x1", Requests, { body: { workId: w, targetType: "work", targetId: w, kind: "authenticity", question: "?" } })).json.id;
    const v = await as("p2-ana", Verify, { params: { id: req }, body: { outcome: "supports", method: "ok", coiDeclared: false } });
    expect(v.json.independenceIssues).toContain("invite_link");
  });
  it("rate limits writes per account", async () => {
    process.env.RCS_RATE_LIMITS = "on";
    try {
      const codes: number[] = [];
      for (let i = 0; i < 7; i++) codes.push((await callM(Signup, { body: { email: `rl${i}@p2.test`, password: PW, displayName: "x", handle: `p2-rl${i}` } })).status);
      expect(codes).toContain(429);
    } finally {
      process.env.RCS_RATE_LIMITS = "off";
    }
  });
  it("profile updates cannot change role (no mass assignment)", async () => {
    await as("p2-di", Me, { method: "PATCH", body: { displayName: "Dr di", role: "platform_admin", user_id: pid["p2-ana"] } });
    const u = await q1<{ role: string }>(`select u.role from users u join rcs_profiles p on p.user_id = u.id where p.id = $1`, [pid["p2-di"]]);
    expect(u!.role).toBe("rcs_member");
  });
  it("logs privilege changes in the database and shows them to members; the log cannot be edited", async () => {
    await q(`update users set role = 'platform_admin' where email = 'p2-hy@p2.test'`);
    await q(`update users set role = 'rcs_member' where email = 'p2-hy@p2.test'`);
    // A role change ends the member's sessions; the old cookie no longer works and they sign in again.
    expect((await as("p2-hy", Transparency)).status).toBe(401);
    const relogin = await callM(Login, { body: { email: "p2-hy@p2.test", password: PW } });
    ck["p2-hy"] = (relogin.res.headers.get("set-cookie") ?? "").split(";")[0];
    expect((await as("p2-hy", Transparency)).status).toBe(200);
    const t = (await as("p2-cy", Transparency)).json;
    expect(t.privilegeChanges.some((l: { handle: string; new_role: string }) => l.handle === "p2-hy" && l.new_role === "platform_admin")).toBe(true);
    expect(t.limits.join(" ")).toMatch(/do not technically prevent/);
    expect((await as("ops", Transparency)).status).toBe(403);
    await expect(q(`delete from rcs_privilege_log`)).rejects.toThrow(/append-only/);
  });
  it("every Phase 2 record is in the ledger and the chain is intact", async () => {
    const r = (await as("p2-ana", Ledger)).json;
    expect(r.chainIntact).toBe(true);
    expect(r.mismatches).toEqual([]);
  });
});

describe("adversarial", () => {
  it("detects a three-member verification ring", async () => {
    const mk = async (who: string) => (await as(who, Works, { body: { kind: "dataset", title: `ring ${who}`, visibility: "members" } })).json.id;
    const [wa, wb, wc] = [await mk("p2-bo"), await mk("p2-fi"), await mk("p2-hy")];
    const req = async (owner: string, w: string) => (await as(owner, Requests, { body: { workId: w, targetType: "work", targetId: w, kind: "authenticity", question: "?" } })).json.id;
    await as("p2-bo", Verify, { params: { id: await req("p2-fi", wb) }, body: { outcome: "supports", method: "ok", coiDeclared: false } }); // bo → fi
    await as("p2-fi", Verify, { params: { id: await req("p2-hy", wc) }, body: { outcome: "supports", method: "ok", coiDeclared: false } }); // fi → hy
    const v = await as("p2-hy", Verify, { params: { id: await req("p2-bo", wa) }, body: { outcome: "supports", method: "ok", coiDeclared: false } }); // hy → bo closes the ring
    expect(v.json.independenceIssues).toContain("verification_cycle");
  });
  it("co-authors do not count as independent verifiers of each other", async () => {
    const c = (await as("p2-ana", Contribs, { params: { id: work }, body: { contributorHandle: "p2-di", ctype: "data", description: "Collected samples" } })).json.id;
    await as("p2-di", ContribOne, { params: { id: c }, body: { action: "confirm" } });
    const w = (await as("p2-ana", Works, { body: { kind: "paper", title: "Another fictional paper", visibility: "members" } })).json.id;
    const req = (await as("p2-ana", Requests, { body: { workId: w, targetType: "work", targetId: w, kind: "authenticity", question: "?" } })).json.id;
    expect((await as("p2-di", Verify, { params: { id: req }, body: { outcome: "supports", method: "ok", coiDeclared: false } })).json.independenceIssues).toContain("coauthor");
  });
  it("private evidence and other members' audits cannot be probed by id", async () => {
    const e = (await as("p2-ana", Evidence, { params: { id: work }, body: { evidenceClass: "original", kind: "experiment_log", description: "secret", acquisitionPath: "x", visibility: "private" } })).json.id;
    expect((await as("p2-cy", Facets, { params: { id: e } })).status).toBe(404);
    expect((await as("p2-cy", Facets, { params: { id: "00000000-0000-0000-0000-000000000000" } })).status).toBe(404);
  });
  it("the simulator runs on the server, stores config, seeds and results, and labels them synthetic", async () => {
    const r = await as("p2-cy", Sims, { body: { seeds: 3, researchers: 100, periods: 8, sweep: "collusion" } });
    expect(r.status).toBe(201);
    expect(r.json.notice).toMatch(/not evidence about real institutions/);
    expect(r.json.results.length).toBe(8);
    expect(r.json.sweeps.length).toBe(4);
    const row = await q1<{ seeds: number[] }>(`select seeds from rcs_simulation_runs where id = $1`, [r.json.id]);
    expect(row!.seeds).toEqual([1, 2, 3]);
  });
});

describe("account deletion covers Phase 2 records", () => {
  it("removes the member's Phase 2 records, keeps pledges given to others, and leaves the ledger consistent", async () => {
    const Delete = await import("@/app/api/v1/rcs/me/delete/route");
    await member("p2-del", "Lab Gone");
    const me = pid["p2-del"];
    const w = (await as("p2-del", Works, { body: { kind: "dataset", title: "To be deleted (fictional)", visibility: "members" } })).json.id;
    expect((await as("p2-del", Attr, { params: { id: w }, body: { relation: "causal", holderEntityId: instrument, description: "Imaging", basis: "Log" } })).status).toBe(201);
    expect((await as("p2-del", RelClaims, { params: { id: w }, body: { toWorkId: work, aspect: "similarity", basis: "Same assay layout" } })).status).toBe(201);
    expect((await as("p2-del", Rdt, { body: { axis: "economic_incentive", context: "Role", status: "unresolved", evidenceLevel: "B_structural_inference", description: "Budget note" } })).status).toBe(201);
    expect((await as("p2-del", Guarantees, { body: { kind: "endorsement", purpose: "p", scope: "s", days: 30 } })).status).toBe(201);
    const audit = (await as("p2-del", Audits, { body: { concern: "uncredited_use", summary: "Draft claim", workId: w } })).json.id;
    expect((await as("p2-del", AuditItems, { params: { id: audit }, body: { kind: "evidence", body: "Draft evidence" } })).status).toBe(201);
    const other = (await as("p2-gu", Guarantees, { body: { kind: "endorsement", purpose: "for gu", scope: "s", days: 30 } })).json.id;
    expect((await as("p2-del", Pledges, { params: { id: other }, body: { commitment: "Help" } })).status).toBe(201);

    const r = await as("p2-del", Delete, { body: { confirm: "DELETE" } });
    expect(r.status).toBe(200);
    for (const [table, col] of [["rcs_attributions", "created_by"], ["rcs_relation_claims", "asserted_by"], ["rcs_rdt_observations", "subject_id"], ["rcs_guarantees", "beneficiary_id"], ["rcs_audits", "claimant_id"]]) {
      expect((await q(`select 1 from ${table} where ${col} = $1`, [me])).length, table).toBe(0);
    }
    expect((await q(`select 1 from rcs_guarantee_pledges where guarantor_id = $1 and guarantee_id = $2`, [me, other])).length).toBe(1);
    const l = (await as("p2-ana", Ledger)).json;
    expect(l.chainIntact).toBe(true);
    expect(l.mismatches).toEqual([]);
  });
});
