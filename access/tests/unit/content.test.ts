import { describe, expect, it } from "vitest";
import { ja } from "@/lib/i18n/ja";
import { en } from "@/lib/i18n/en";
import { matchSources, SOURCES } from "@/lib/housing/sources";
import { can } from "@/lib/auth/permissions";
import { metrics, syntheticCases } from "@/lib/research/synthetic";

function shape(o: unknown, path = ""): string[] {
  if (Array.isArray(o)) return [`${path}[${o.length}]`];
  if (o && typeof o === "object") return Object.entries(o).flatMap(([k, v]) => shape(v, `${path}.${k}`));
  return [path];
}

describe("Japanese and English", () => {
  it("have exactly the same keys and list lengths", () => {
    expect(shape(en).sort()).toEqual(shape(ja).sort());
  });
  it("have no empty strings", () => {
    const empties = (o: unknown): boolean => (typeof o === "string" ? o.trim() === "" : o && typeof o === "object" ? Object.values(o).some(empties) : false);
    expect(empties(ja)).toBe(false);
    expect(empties(en)).toBe(false);
  });
});

describe("housing sources", () => {
  it("each has an https URL, both languages and a last-checked date", () => {
    for (const s of SOURCES) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.name.ja && s.name.en && s.what.ja && s.what.en).toBeTruthy();
      expect(s.lastChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
  });
  it("filters by situation and shows everything when nothing is selected", () => {
    expect(matchSources([])).toHaveLength(SOURCES.length);
    expect(matchSources(["foreign_resident"]).some((s) => s.id === "foreign-rental")).toBe(true);
    expect(matchSources(["foreign_resident"]).some((s) => s.id === "toei-eligibility")).toBe(false);
  });
});

describe("permissions", () => {
  it("separates roles", () => {
    expect(can("viewer", "case:write")).toBe(false);
    expect(can("caseworker", "hold:decide")).toBe(false);
    expect(can("org_admin", "hold:decide")).toBe(true);
    expect(can("researcher", "case:read")).toBe(false);
    expect(can("platform_admin", "case:read")).toBe(false);
  });
});

describe("synthetic research data", () => {
  it("is deterministic and internally consistent", () => {
    const a = metrics(syntheticCases());
    expect(a).toEqual(metrics(syntheticCases()));
    expect(a.retained90.yes).toBeLessThanOrEqual(a.retained30.yes);
    expect(a.correctedNotHoused).toBeGreaterThanOrEqual(0);
  });
});
