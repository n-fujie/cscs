import { describe, expect, it } from "vitest";
import { CLOCK_OF, daysBetween, isIsoDate, summarise, systemBodilyGap, todayIso } from "@/lib/clocks";

describe("dates", () => {
  it("accepts only real calendar dates", () => {
    expect(isIsoDate("2026-12-03")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("03/12/2026")).toBe(false);
    expect(isIsoDate("")).toBe(false);
  });
  it("counts days across months and leap years", () => {
    expect(daysBetween("2026-12-03", "2026-12-10")).toBe(7);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2026-12-10", "2026-12-03")).toBe(-7);
  });
  it("uses Japan time for today", () => {
    expect(todayIso(new Date("2026-12-03T16:00:00Z"))).toBe("2026-12-04");
    expect(todayIso(new Date("2026-12-03T14:00:00Z"))).toBe("2026-12-03");
  });
});

describe("three clocks", () => {
  it("maps each deadline kind to a clock", () => {
    expect(CLOCK_OF.eviction).toBe("bodily");
    expect(CLOCK_OF.re_review).toBe("system");
    expect(CLOCK_OF.credit_update).toBe("credit");
  });
  it("finds the nearest pending deadline per clock and ignores resolved ones", () => {
    const s = summarise(
      [
        { kind: "eviction", dueOn: "2026-12-20", outcome: "pending" },
        { kind: "emergency_support", dueOn: "2026-12-10", outcome: "pending" },
        { kind: "re_review", dueOn: "2026-12-05", outcome: "met" },
        { kind: "re_review", dueOn: "2027-01-10", outcome: "pending" },
      ],
      "2026-12-03",
    );
    expect(s.bodily.next?.dueOn).toBe("2026-12-10");
    expect(s.bodily.next?.daysLeft).toBe(7);
    expect(s.system.next?.dueOn).toBe("2027-01-10");
    expect(s.system.met).toBe(1);
    expect(s.credit.next).toBeNull();
  });
  it("reports overdue deadlines as negative days", () => {
    const s = summarise([{ kind: "eviction", dueOn: "2026-12-01", outcome: "pending" }], "2026-12-03");
    expect(s.bodily.next?.daysLeft).toBe(-2);
  });
  it("flags when the institution's process ends after the life deadline", () => {
    expect(systemBodilyGap([
      { kind: "eviction", dueOn: "2026-12-20", outcome: "pending" },
      { kind: "re_review", dueOn: "2027-01-19", outcome: "pending" },
    ])).toBe(30);
    expect(systemBodilyGap([
      { kind: "eviction", dueOn: "2026-12-20", outcome: "pending" },
      { kind: "re_review", dueOn: "2026-12-10", outcome: "pending" },
    ])).toBe(-10);
    expect(systemBodilyGap([{ kind: "eviction", dueOn: "2026-12-20", outcome: "pending" }])).toBeNull();
  });
});
