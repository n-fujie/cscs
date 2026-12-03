import { describe, expect, it } from "vitest";
import { AllocationSchema, CaseCreateSchema, GuarantorSchema, ReportSchema, SurveySchema } from "@/lib/validation";

describe("input validation", () => {
  it("rejects a refusal date before the application date", () => {
    expect(CaseCreateSchema.safeParse({ refCode: "A-1", appliedOn: "2026-12-05", refusedOn: "2026-12-01" }).success).toBe(false);
  });
  it("rejects a reason text when no reason was stated (no fabricated reasons)", () => {
    expect(CaseCreateSchema.safeParse({ refCode: "A-1", reasonStatus: "unknown", refusalReason: "収入" }).success).toBe(false);
    expect(CaseCreateSchema.safeParse({ refCode: "A-1", reasonStatus: "stated", refusalReason: "収入" }).success).toBe(true);
  });
  it("rejects malformed references and dates", () => {
    expect(CaseCreateSchema.safeParse({ refCode: "<script>" }).success).toBe(false);
    expect(CaseCreateSchema.safeParse({ refCode: "A-1", appliedOn: "2026-02-31" }).success).toBe(false);
  });
  it("rejects survey answers out of range and missing consent", () => {
    const ok = { token: "a".repeat(24), consent: true, answers: { refusalCount: 1, reasonGiven: 0, factors: [1, 1, 2], outcome: 0, unnecessaryDocs: 0, area: null } };
    const parsed = SurveySchema.parse(ok);
    expect(parsed.answers.factors).toEqual([1, 2]);
    expect(SurveySchema.safeParse({ ...ok, consent: false }).success).toBe(false);
    expect(SurveySchema.safeParse({ ...ok, answers: { ...ok.answers, outcome: 9 } }).success).toBe(false);
    expect(SurveySchema.safeParse({ ...ok, token: "bad token!" }).success).toBe(false);
  });
  it("rejects a per-case cap above the total cap, and non-positive amounts", () => {
    expect(GuarantorSchema.safeParse({ name: "g", capTotalYen: 100, capPerCaseYen: 200, termMonths: 12 }).success).toBe(false);
    expect(AllocationSchema.safeParse({ guarantorId: crypto.randomUUID(), caseId: crypto.randomUUID(), amountYen: 0, termEnd: "2027-01-01", idempotencyKey: "k".repeat(20) }).success).toBe(false);
  });
  it("requires a meaningful report body", () => {
    expect(ReportSchema.safeParse({ token: "t".repeat(20), kind: "other", body: "short" }).success).toBe(false);
  });
});
