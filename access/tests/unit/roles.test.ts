import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AUDIENCES, AUDIENCE_ITEMS, audienceOf } from "@/lib/rcs/roles";

describe("role-separated views (spec §11)", () => {
  it("every view's sections exist as pages and belong to one view only", () => {
    const all = AUDIENCES.flatMap((a) => AUDIENCE_ITEMS[a]);
    expect(new Set(all).size).toBe(all.length);
    for (const k of all) expect(existsSync(`src/app/[lang]/rcs/${k === "dashboard" ? "" : `${k}/`}page.tsx`)).toBe(true);
  });
  it("the current view follows the path", () => {
    expect(audienceOf("/en/rcs", "en")).toBe("researcher");
    expect(audienceOf("/ja/rcs/rsrs/bearers", "ja")).toBe("technician");
    expect(audienceOf("/en/rcs/protection/abc", "en")).toBe("operator");
    expect(audienceOf("/en/rcs/atlas/lab", "en")).toBe("research");
    expect(audienceOf("/en/rcs/integration", "en")).toBe("research");
  });
});
