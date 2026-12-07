import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DIMENSION_SCALE, GOVERNED, MSOI_INTERVALS } from "@/lib/rcs/constants";
import { effectiveFrom, fromSnapshot, validateProposedParams } from "@/lib/rcs/params";
import { claimStatus, evidenceFacets } from "@/lib/rcs/attribution";
import { availability, effectiveStatus, guaranteeState, type PledgeRow } from "@/lib/rcs/opportunity";
import { aspectSummary, publicationChecks } from "@/lib/rcs/audits";
import { rdtAxes } from "@/lib/rcs/rdt";
import { median, ratio } from "@/lib/rcs/measures";
import { sameAffiliation } from "@/lib/rcs/links";
import { CONDITIONS, DEFAULT_CONFIG, compare, findings, gini, mulberry32, noBenefitConfig, runOnce, simulate, stat } from "@/lib/rcs/simulator";
import { AttributionSchema, RdtSchema } from "@/lib/rcs/validation";

const day = 86_400_000;

describe("MSOI correction", () => {
  it("uses the eleven reference intervals MS0–MS10 and only as labels", () => {
    expect(MSOI_INTERVALS).toHaveLength(11);
    for (const v of Object.values(DIMENSION_SCALE)) expect(MSOI_INTERVALS).toContain(v);
  });
});

describe("governed parameters", () => {
  it("never go below the fixed floors, whoever votes", () => {
    expect(validateProposedParams("VER-1", { supportedMinVerifiers: 1 })).toHaveLength(1);
    expect(validateProposedParams("VER-1", { supportedMinVerifiers: 2.5 })).toHaveLength(1);
    expect(validateProposedParams("VER-1", { guaranteeMinGuarantors: 3 })).toHaveLength(1); // wrong rule
    expect(validateProposedParams("VER-1", { supportedMinVerifiers: 3 })).toEqual([]);
    expect(GOVERNED.supportedMinGroups.min).toBeGreaterThanOrEqual(2);
  });
  it("a trial version applies during its trial; an expired active version falls back to defaults", () => {
    const now = new Date();
    const base = { effective_from: new Date(now.getTime() - day), expires_at: new Date(now.getTime() + day) };
    let e = effectiveFrom([{ code: "VER-1", status: "active", params: { supportedMinVerifiers: 3 }, ...base }, { code: "VER-1", status: "trial", params: { supportedMinVerifiers: 4 }, ...base }], now);
    expect(e.values.supportedMinVerifiers).toBe(4);
    e = effectiveFrom([{ code: "VER-1", status: "active", params: { supportedMinVerifiers: 3 }, effective_from: base.effective_from, expires_at: new Date(now.getTime() - 1) }], now);
    expect(e.values.supportedMinVerifiers).toBe(2);
    // Out-of-bounds values stored by any means are ignored.
    e = effectiveFrom([{ code: "VER-1", status: "active", params: { supportedMinVerifiers: 1 }, ...base }], now);
    expect(e.values.supportedMinVerifiers).toBe(2);
  });
  it("records opened before Phase 2 read the founding defaults", () => {
    expect(fromSnapshot(null).supportedMinVerifiers).toBe(2);
    expect(fromSnapshot({ supportedMinVerifiers: 3 }).supportedMinVerifiers).toBe(3);
  });
});

describe("attribution", () => {
  it("normative relations need a rule reference; causal ones do not", () => {
    const base = { holderLabel: "x", description: "d", basis: "b" };
    expect(AttributionSchema.safeParse({ ...base, relation: "causal" }).success).toBe(true);
    for (const relation of ["legal_authorship", "responsibility", "ownership", "economic_entitlement"]) {
      expect(AttributionSchema.safeParse({ ...base, relation }).success).toBe(false);
      expect(AttributionSchema.safeParse({ ...base, relation, ruleReference: "Contract §1" }).success).toBe(true);
    }
  });
  it("a single verifier leaves a claim unresolved", () => {
    expect(claimStatus(null)).toBe("claimed");
    expect(claimStatus({ state: "single_verifier_only", independent: { supports: 1, doesNotSupport: 0, inconclusive: 0, groups: 1 }, nonIndependent: 0 })).toBe("unresolved");
    expect(claimStatus({ state: "not_supported", independent: { supports: 0, doesNotSupport: 2, inconclusive: 0, groups: 0 }, nonIndependent: 0 })).toBe("contradicted");
  });
  it("evidence facets keep hash, holding, match, time and authorship apart", () => {
    const f = evidenceFacets({ sha256: "a".repeat(64), recorded_at: new Date(), ts_authority: "TSA", ts_value: new Date(), ts_checked: false }, ["b".repeat(64)], [], false);
    const get = (k: string) => f.find((x) => x.facet === k)!.state;
    expect(get("independent_timestamp")).toBe("asserted_not_verified");
    expect(get("match_with_original")).toBe("no_registered_version_matches");
    expect(get("authorship")).toBe("not_established");
    expect(f.map((x) => x.facet)).toEqual(["hash_registered", "possession", "match_with_original", "registration_time", "independent_timestamp", "authorship"]);
  });
});

describe("guarantees and opportunities", () => {
  const p = (id: string, aff: string | null, extra: Partial<PledgeRow> = {}): PledgeRow => ({ id, guarantor_id: id, guarantor_handle: id, affiliation: aff, status: "active", withdraw_effective_at: null, independence_issues: [], commitment: "c", hours_per_month: null, replaces_id: null, created_at: "", ...extra });
  const g = { status: "open", starts_at: new Date(Date.now() - day), expires_at: new Date(Date.now() + day) };
  const req = { guaranteeMinGuarantors: 2, guaranteeMinGroups: 2 };
  it("counts only independent pledges from enough groups", () => {
    expect(guaranteeState(g, [p("a", "X"), p("b", "X")], req).state).toBe("insufficient");
    expect(guaranteeState(g, [p("a", "X"), p("b", "Y")], req).state).toBe("effective");
    expect(guaranteeState(g, [p("a", "X"), p("b", "Y", { independence_issues: ["reciprocal_guarantee"] })], req).state).toBe("insufficient");
    expect(guaranteeState(g, [p("a", "X"), p("b", "Y", { status: "withdrawing", withdraw_effective_at: new Date(Date.now() + day) })], req).state).toBe("needs_replacement");
    expect(guaranteeState({ ...g, expires_at: new Date(Date.now() - 1) }, [p("a", "X"), p("b", "Y")], req).state).toBe("expired");
  });
  it("availability is separate from eligibility, and lapsed holds free the place", () => {
    const o = { status: "open", opens_at: new Date(Date.now() - day), closes_at: new Date(Date.now() + day), capacity: 1 };
    expect(availability(o, [{ status: "paused", hold_until: new Date(Date.now() + day) }]).available).toBe(false);
    expect(availability(o, [{ status: "paused", hold_until: new Date(Date.now() - 1) }]).available).toBe(true);
    expect(availability({ ...o, closes_at: new Date(Date.now() - 1) }, []).reasons).toContain("deadline has passed");
    expect(effectiveStatus({ status: "reserved", hold_until: new Date(Date.now() - 1) })).toBe("reservation_lapsed");
  });
});

describe("utilization audit", () => {
  it("agreement on an aspect needs enough counted reviewers and no disagreement", () => {
    const at = new Date();
    const counted = new Set(["r1", "r2"]);
    const s = aspectSummary([
      { aspect: "similarity", reviewer: "r1", status: "supported", level: "A_documented", at },
      { aspect: "similarity", reviewer: "r2", status: "supported", level: "A_documented", at },
      { aspect: "actual_use", reviewer: "r1", status: "supported", level: "B_structural_inference", at },
      { aspect: "actual_use", reviewer: "r2", status: "unresolved", level: "C_withheld", at },
      { aspect: "actual_use", reviewer: "x", status: "supported", level: "A_documented", at }, // not counted
    ], counted, 2);
    expect(s.similarity.agreed).toBe("supported");
    expect(s.actual_use.agreed).toBeNull();
    expect(s.actual_use.reviewers).toBe(2);
  });
  it("publication needs consent, two groups, the respondent heard and objections decided", () => {
    const reviewers = [{ reviewer_id: "r1", independent: true, status: "active", affiliation: "A" }, { reviewer_id: "r2", independent: true, status: "active", affiliation: "A" }];
    const items = [{ id: "f1", kind: "finding", author_id: "r1", responds_to: null }, { id: "f2", kind: "finding", author_id: "r2", responds_to: null }];
    const a = { status: "findings_recorded", claimant_consents_publication: true, respondent_profile_id: null, respondent_deadline: null };
    expect(publicationChecks(a, reviewers, items, 2).find((c) => c.check === "independent_reviewers")!.passed).toBe(false); // one group
    reviewers[1].affiliation = "B";
    expect(publicationChecks(a, reviewers, items, 2).every((c) => c.passed)).toBe(true);
    expect(publicationChecks({ ...a, claimant_consents_publication: false }, reviewers, items, 2).every((c) => c.passed)).toBe(false);
  });
});

describe("researcher discard threshold", () => {
  it("keeps three axes independent", () => {
    const at = new Date();
    const v = rdtAxes([
      { axis: "technical_substitutability", status: "supported", evidence_level: "A_documented", occurred_at: null, created_at: at },
      { axis: "economic_incentive", status: "supported", evidence_level: "A_documented", occurred_at: null, created_at: at },
    ]);
    expect(v.actual_exclusion.status).toBe("not_observed");
    expect(v.actual_exclusion.exclusionEstablished).toBe(false);
  });
  it("refuses a supported exclusion without a documented, dated event", () => {
    const base = { axis: "actual_exclusion", context: "c", status: "supported", description: "d" };
    expect(RdtSchema.safeParse({ ...base, evidenceLevel: "B_structural_inference" }).success).toBe(false);
    expect(RdtSchema.safeParse({ ...base, evidenceLevel: "A_documented" }).success).toBe(false);
    expect(RdtSchema.safeParse({ ...base, evidenceLevel: "A_documented", occurredAt: "2026-01-01T00:00:00Z" }).success).toBe(true);
  });
});

describe("measurements and links", () => {
  it("a zero denominator is not measured rather than zero", () => {
    expect(ratio(0, 0)).toBeNull();
    expect(ratio(1, 4)).toBe(0.25);
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
  });
  it("'independent' is not a shared affiliation", () => {
    expect(sameAffiliation("Independent", "independent")).toBe(false);
    expect(sameAffiliation("Lab A", " lab a ")).toBe(true);
    expect(sameAffiliation(null, "Lab A")).toBe(false);
  });
  it("Phase 2 tables add no score, rank or composite column", () => {
    const schema = readFileSync(new URL("../../db/schema.sql", import.meta.url), "utf8");
    const phase2 = schema.slice(schema.indexOf("Research Credit Sharing — Phase 2"));
    expect(phase2).not.toMatch(/\b(score|rank|rating|reputation|karma|points|composite|overall)\w*\s+(int|numeric|real|double|float|bigint)/i);
  });
});

describe("institutional comparison simulator", () => {
  const small = { ...DEFAULT_CONFIG, researchers: 150, periods: 12, seeds: [1, 2, 3, 4, 5, 6] };
  it("is deterministic for a seed and varies across seeds", () => {
    const a = runOnce(small, CONDITIONS.all_cscs, 7), b = runOnce(small, CONDITIONS.all_cscs, 7), c = runOnce(small, CONDITIONS.all_cscs, 8);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    const r = mulberry32(1);
    expect(r()).toBeGreaterThanOrEqual(0);
  });
  it("produces rates between 0 and 1 and reports intervals across seeds", () => {
    const res = compare(small);
    expect(res.map((r) => r.condition)).toEqual(Object.keys(CONDITIONS));
    for (const r of res) for (const k of ["acquisition", "retention", "falseExclusion", "falseApproval", "reentry"] as const) {
      const m = r.metrics[k].mean;
      if (m !== null) { expect(m).toBeGreaterThanOrEqual(0); expect(m).toBeLessThanOrEqual(1); }
      expect(r.metrics[k].n).toBe(6);
    }
    expect(stat([1, 2, 3]).ci95).not.toBeNull();
  });
  it("does not assume CSCS wins: with the default model at least one CSCS condition is worse than the control on some metric", () => {
    const f = findings(compare(small));
    expect(f.some((x) => x.direction === "worse_than_control")).toBe(true);
  });
  it("with the mechanisms' benefits switched off, the costs remain visible", () => {
    const f = findings(compare(noBenefitConfig(small)));
    expect(f.some((x) => x.direction === "worse_than_control")).toBe(true);
    expect(noBenefitConfig(small).guaranteeProtection).toBe(0);
  });
  it("collusion rings show up in collective guarantees", () => {
    const none = compare({ ...small, collusion: 0, lotteryShare: 1 }).find((r) => r.condition === "collective_guarantee")!;
    const many = compare({ ...small, collusion: 0.4, lotteryShare: 1 }).find((r) => r.condition === "collective_guarantee")!;
    expect(none.metrics.collusiveGuaranteeShare.mean).toBe(0);
    expect(many.metrics.collusiveGuaranteeShare.mean!).toBeGreaterThan(0);
  });
  it("a simple majority lets rule revision move the threshold; the result reports who held that power", () => {
    const r = compare({ ...small, ruleSupermajority: 0.5 }).find((x) => x.condition === "collective_rule_revision")!;
    expect(r.metrics.thresholdDrift.mean).not.toBe(0);
    expect(r.metrics.ruleChangePowerConcentration.mean).not.toBeNull();
  });
  it("labels results as synthetic and runs sweeps", () => {
    const out = simulate(small, "substitutability");
    expect(out.notice).toMatch(/Synthetic/);
    expect(out.sweeps.map((s) => s.value)).toEqual([0, 0.3, 0.6, 0.9]);
  });
  it("gini", () => {
    expect(gini([1, 1, 1, 1])).toBe(0);
    expect(gini([0, 0, 0, 4])).toBeCloseTo(0.75);
    expect(gini([1])).toBeNull();
  });
});
