import { describe, expect, it } from "vitest";
import { redact } from "@/lib/appeal/redact";
import { draft } from "@/lib/appeal/templates";

describe("redaction before any AI call", () => {
  it("masks emails, phone numbers, postcodes and long numbers", () => {
    const { text, masked } = redact("連絡先 taro@example.com / 090-1234-5678 / 〒150-0001 / 1234 5678 9012 / 口座 1234567");
    expect(text).not.toMatch(/example\.com|1234-5678|150-0001|9012|1234567/);
    expect(masked).toBeGreaterThanOrEqual(5);
  });
  it("leaves ordinary prose alone", () => {
    expect(redact("2026年12月3日に審査結果を受け取りました。").masked).toBe(0);
  });
});

describe("letter templates", () => {
  const fields = { recipient: "保証会社X", applicationDate: "2026-11-01", refusalDate: "2026-11-05" };
  it("produces Japanese and English letters for every type", () => {
    for (const type of ["reason_inquiry", "credit_correction", "re_review", "alternative_documents"] as const) {
      expect(draft("ja", type, fields)).toContain("保証会社X");
      expect(draft("en", type, fields)).toContain("To: 保証会社X");
    }
  });
  it("formats dates and leaves personal details as handwritten blanks", () => {
    const ja = draft("ja", "reason_inquiry", fields);
    expect(ja).toContain("2026年11月1日");
    expect(ja).toContain("（手書き）");
    expect(draft("en", "reason_inquiry", fields)).toContain("1 November 2026");
  });
  it("never invents a refusal reason", () => {
    const ja = draft("ja", "reason_inquiry", { recipient: "A" });
    for (const word of ["滞納", "収入が", "国籍", "雇用形態"]) expect(ja).not.toContain(word);
  });
});
