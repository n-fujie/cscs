import { describe, expect, it } from "vitest";
import {
  CANDIDATES, ENDPOINTS, STUDY_A_EXPECTED, clocks, evidenceProblems, fixture, obligationState, restrictionProblems, reviewProblems, separationWitnesses, studyA, studyB,
} from "@/lib/protection/core";

// Book IV as pure rules. Constructed fixtures only: nothing here predicts offending or scores anyone.

describe("Study A (§8): exhaustive Boolean fixture", () => {
  const a = studyA();
  it("reproduces the positive counts and the minimal sufficient sets", () => {
    expect(a.positives).toEqual(STUDY_A_EXPECTED.positives);
    for (const e of ENDPOINTS) expect(a.minimalSets[e].length).toBe(STUDY_A_EXPECTED.minimalSets[e]);
    expect(a.overlap).toBe(16);
    expect(a.minimalSets.either).toEqual(expect.arrayContaining([["A", "U", "I", "V"], ["A", "U", "I", "D"], ["A", "U", "C", "V"]]));
  });
  it("reproduces every subtraction contrast of Figure 1", () => {
    expect(a.subtraction).toEqual(STUDY_A_EXPECTED.subtraction);
  });
  it("reproduces the exchange audit (§8.3): 10/16/4/6/10 and 2 jointly", () => {
    expect(a.exchange).toHaveLength(36);
    expect(a.invariantPairs).toEqual(STUDY_A_EXPECTED.invariantPairs);
    expect(a.jointPairs).toEqual([["A", "U"], ["L", "R"]]);
    expect(a.fullPanelClasses).toHaveLength(7);
    expect(a.activeEither).toHaveLength(5);
  });
  it("endpoints are nested: repeated ⊂ residual ⊂ either", () => {
    for (let m = 0; m < 512; m++) {
      const s = Object.fromEntries(CANDIDATES.map((c, i) => [c, !!(m & (1 << i))])) as Parameters<typeof fixture>[0];
      const f = fixture(s);
      if (f.repeated) expect(f.residual).toBe(true);
      if (f.residual) expect(f.either).toBe(true);
    }
  });
});

describe("separation witnesses (§6.2)", () => {
  const w = separationWitnesses();
  it("has 16 assignments; contact and permission, incidence and restoration come apart", () => {
    expect(w.rows).toHaveLength(16);
    const [first, second] = w.contactVsPermission;
    expect(first.delivery || second.delivery).toBe(false);
    expect(first.contact).toBe(true);
    expect(second.contact).toBe(false);
    const [paid, unpaid] = w.incidenceVsRestoration;
    expect(paid.restored && paid.cost === 4).toBe(true);
    expect(!unpaid.restored && unpaid.cost === 0).toBe(true);
  });
});

describe("evidence addresses (§4.2, §5.2)", () => {
  const base = { ms: "MS6" as const, window: "T2" as const, bridge: "transmission" as const };
  it("a supported bridge needs its source; unresolved does not", () => {
    expect(evidenceProblems({ ...base, status: "supported" })).toContain("source_required");
    expect(evidenceProblems({ ...base, status: "unresolved" })).toEqual([]);
  });
  it("clocks are ordered and a later upload does not stand in for occurrence", () => {
    expect(evidenceProblems({ ...base, status: "unresolved", occurredAt: "2026-12-02T00:00:00Z", acquiredAt: "2026-12-01T00:00:00Z" })).toContain("acquired_before_occurred");
    expect(evidenceProblems({ ...base, status: "not_observed", verifiedAt: "2026-12-02T00:00:00Z" })).toContain("unobserved_not_verified");
  });
});

describe("scoped restriction (§9.1, §9.4)", () => {
  const ok = { scope: "reserve_administration", ground: "contract_breach", evidence: "Payment outside contract v3", authority: "Rule 4, fund office", alternativeRoute: "Staffed desk", decidedOn: "2026-12-08", reviewDue: "2026-12-20" };
  it("accepts a justified restriction of one operation", () => expect(restrictionProblems(ok)).toEqual([]));
  it("never restricts basic support, challenge or participation", () => {
    for (const scope of ["basic_support", "challenge_decision", "political_participation", "protected_service", "all_operations"]) expect(restrictionProblems({ ...ok, scope })).toContain("scope_not_restrictable");
  });
  it("refuses every prohibited ground", () => {
    for (const ground of ["credit_history", "poverty", "prior_record", "dissent", "complaint_against_officer", "protected_characteristic", "biometric", "predicted_offending", "unresolved_review"])
      expect(restrictionProblems({ ...ok, ground })).toContain("prohibited_ground");
  });
  it("needs evidence, authority, an alternative route and a review within 14 days", () => {
    const p = restrictionProblems({ ...ok, evidence: "", authority: null, alternativeRoute: " ", reviewDue: "2026-12-23" });
    expect(p).toEqual(expect.arrayContaining(["evidence_required", "authority_required", "alternative_route_required", "review_too_late"]));
  });
  it("an office cannot restrict an operation that concerns itself", () => {
    expect(restrictionProblems({ ...ok, decidedOffice: "Fund office", concernsOffice: "fund office" })).toContain("decider_conflict");
  });
});

describe("independent review (§10.6, §12.2)", () => {
  const r = { decidedOffice: "Fund office", concernsOffice: "Treasurer", liftedAt: null, reviews: [] };
  const v = { outcome: "lift" as const, reason: "Ground ceased", sameMemberAsDecider: false, reviewedOn: "2026-12-08" };
  it("the decider and the offices involved cannot review", () => {
    expect(reviewProblems(r, { ...v, sameMemberAsDecider: true })).toContain("reviewer_is_decider");
    expect(reviewProblems(r, { ...v, reviewerOffice: "treasurer" })).toContain("reviewer_not_independent");
    expect(reviewProblems(r, { ...v, reviewerOffice: "Independent panel" })).toEqual([]);
  });
  it("retaining needs a next review date within 14 days; nothing renews automatically", () => {
    expect(reviewProblems(r, { ...v, outcome: "retain" })).toContain("next_review_required");
    expect(reviewProblems(r, { ...v, outcome: "retain", nextReviewDue: "2026-12-30" })).toContain("review_too_late");
    expect(reviewProblems(r, { ...v, outcome: "retain", nextReviewDue: "2026-12-15" })).toEqual([]);
  });
  it("unknown needs no reason and is not a decision", () => {
    expect(reviewProblems(r, { outcome: "unknown", sameMemberAsDecider: false, reviewedOn: "2026-12-08" })).toEqual([]);
  });
});

describe("separate clocks (§7.4)", () => {
  const t = (d: string) => `${d}T00:00:00.000Z`;
  it("lifting keeps the historical finding; clearing is not delivery", () => {
    const k = clocks({ liftedAt: t("2026-12-09"), reviewDue: "2026-12-10", today: "2026-12-11", reviews: [{ outcome: "lift", created_at: t("2026-12-09") }], findings: [{ status: "supported", created_at: t("2026-12-05") }], deliveries: [] });
    expect(k.historical).toBe("supported");
    expect(k.protective).toBe("lifted");
    expect(k.restoration).toBe("none");
    expect(k.overdue).toBe(false);
    expect(k.notes).toEqual(expect.arrayContaining(["lift_keeps_history", "cleared_not_delivered"]));
  });
  it("a substitute is not restoration; an overdue review is an institutional failure", () => {
    const k = clocks({ liftedAt: null, reviewDue: "2026-12-01", today: "2026-12-08", reviews: [], findings: [], deliveries: [{ kind: "substitute", adequacy: "unresolved", created_at: t("2026-12-03") }] });
    expect(k.restoration).toBe("substitute");
    expect(k.overdue).toBe(true);
    expect(k.notes).toEqual(expect.arrayContaining(["substitute_not_restoration", "overdue_institutional_failure"]));
  });
  it("two unknown reviews require escalation; a retain moves the review date", () => {
    const k = clocks({ liftedAt: null, reviewDue: "2026-12-10", today: "2026-12-08", reviews: [
      { outcome: "retain", next_review_due: "2026-12-20", created_at: t("2026-12-05") }, { outcome: "unknown", created_at: t("2026-12-06") }, { outcome: "unknown", created_at: t("2026-12-07") },
    ], findings: [], deliveries: [] });
    expect(k.escalate).toBe(true);
    expect(k.reviewDue).toBe("2026-12-20");
    expect(k.protectiveWarrant).toBe("warranted");
  });
  it("an obligation stays open until fulfilled", () => {
    expect(obligationState({ due_on: "2026-12-01", fulfilled_on: null }, "2026-12-08")).toBe("overdue");
    expect(obligationState({ due_on: "2026-12-01", fulfilled_on: "2026-12-02" }, "2026-12-08")).toBe("fulfilled");
  });
});

describe("Study B (§10.1–§10.3), own seeds", () => {
  const b = studyB(2);
  const row = (a: string) => b.rows.find((r) => r.arm === a)!;
  it("staff equivalent is identical and the broad freeze only harms basic support", () => {
    expect(b.invariants).toEqual({ staffIdentical: true, freezeElevatedIdentical: true, freezeNeverIncreasesBasic: true });
    expect(b.contrasts.freezeVsDualBasic.better).toBe(0);
    expect(row("dual_freeze").basic).toBeLessThan(row("assisted_dual").basic);
  });
  it("assisted access reaches more people; dual review trades legitimate delivery for fewer invalid ones", () => {
    expect(row("assisted_direct").unreached).toBeLessThan(row("app_direct").unreached);
    expect(b.contrasts.dualVsScopedInvalid.meanDiff).toBeLessThan(0);
    expect(b.contrasts.dualVsScopedLegit.meanDiff).toBeLessThan(0);
    expect(row("dual_hold_no_recourse").legit).toBeLessThan(row("dual_hold").legit);
  });
  it("common failure is not removed by a second check", () => {
    expect(b.commonFailure.assisted_dual.with).toBeGreaterThan(b.commonFailure.assisted_dual.without);
  });
  it("is deterministic", () => expect(studyB(1)).toEqual(studyB(1)));
});
