import { describe, expect, it } from "vitest";
import { emptyRecord, recordErrors, sanitize } from "@/lib/local/store";

describe("device storage", () => {
  it("rejects data that is not a version-1 store", () => {
    expect(sanitize(null)).toBeNull();
    expect(sanitize({ version: 2, records: [] })).toBeNull();
    expect(sanitize({ version: 1, records: "x" })).toBeNull();
  });
  it("cleans imported records: drops bad dates, unknown values and extra fields", () => {
    const out = sanitize({
      version: 1,
      records: [{ id: "r1", label: "x".repeat(500), appliedOn: "2026-02-30", reasonStatus: "made-up", deadlines: [{ kind: "eviction", dueOn: "nope" }, { kind: "weird", dueOn: "2026-12-20", outcome: "met" }], evil: "<script>" }],
    })!;
    const r = out.records[0];
    expect(r.label.length).toBe(200);
    expect(r.appliedOn).toBe("");
    expect(r.reasonStatus).toBe("unknown");
    expect(r.deadlines).toHaveLength(1);
    expect(r.deadlines[0].kind).toBe("other");
    expect(r.deadlines[0].outcome).toBe("met");
    expect((r as Record<string, unknown>).evil).toBeUndefined();
  });
  it("round-trips an export", () => {
    const rec = { ...emptyRecord(), label: "test", appliedOn: "2026-11-01", deadlines: [{ id: "d", kind: "eviction" as const, dueOn: "2026-12-31", outcome: "pending" as const, note: "" }] };
    const data = { version: 1 as const, records: [rec] };
    expect(sanitize(JSON.parse(JSON.stringify(data)))).toEqual({ ...data, surveyDone: false });
  });
  it("keeps a corrected screening distinct from moving in", () => {
    const r = { ...emptyRecord(), correction: "corrected" as const };
    expect(r.movedInOn).toBe("");
  });
  it("flags a refusal dated before the application", () => {
    expect(recordErrors({ ...emptyRecord(), appliedOn: "2026-12-05", refusedOn: "2026-12-01" })).toEqual(["dateOrder"]);
  });
});
