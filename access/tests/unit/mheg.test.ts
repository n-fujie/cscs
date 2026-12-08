import { describe, expect, it } from "vitest";
import { floorVerdict, MHEG_GUARANTEES, MHEG_STAGES, type MhegFinding } from "@/lib/mheg";

// Book I, "The Minimum Human-Ethical Guarantee" and Schedule C.
const all = (f: MhegFinding) => Array<MhegFinding>(12).fill(f);

describe("MHEG", () => {
  it("twelve guarantees in the book's order, in the three Schedule C stages", () => {
    expect(MHEG_GUARANTEES).toHaveLength(12);
    expect(MHEG_GUARANTEES[0].key).toBe("ai_use_notice");
    expect(MHEG_GUARANTEES[6].key).toBe("epistemic_distributive_validity");
    expect(MHEG_GUARANTEES[11].key).toBe("material_restoration");
    expect(MHEG_STAGES.map((s) => MHEG_GUARANTEES.filter((g) => g.stage === s).length)).toEqual([4, 5, 3]);
  });
  it("conjunctive: eleven established cannot make up for the twelfth", () => {
    expect(floorVerdict(true, all("established"))).toBe("established");
    expect(floorVerdict(true, [...all("established").slice(0, 11), "unestablished"])).toBe("unestablished");
    expect(floorVerdict(true, [...all("established").slice(0, 11), "contradicted"])).toBe("defeated");
  });
  it("a contradiction defeats the floor even when others are unresolved", () => {
    expect(floorVerdict(true, ["contradicted", ...all("unestablished").slice(1)])).toBe("defeated");
  });
  it("the floor applies only once the treatment is determined high-impact", () => {
    expect(floorVerdict(null, all("established"))).toBe("not_assessed");
    expect(floorVerdict(false, all("established"))).toBe("not_high_impact");
    expect(floorVerdict(true, all("established").slice(0, 11))).toBe("unestablished");
  });
});
