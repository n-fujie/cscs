import { describe, expect, it } from "vitest";
import { FEATURES, MS_LEVELS } from "@/lib/atlas/core";
import { FEATURE_REGISTER, FIVE_S_KEYS, MS_ATLAS, chainReading, executionLabel, relationIsHypothetical, relationProblems, substrateRunProblems } from "@/lib/atlas/multiscale";

describe("Phase 11 §4 multiscale relations", () => {
  it("covers MS0–MS10 and all twenty features with observation conditions and provenance", () => {
    expect(Object.keys(MS_ATLAS)).toEqual([...MS_LEVELS]);
    expect(FEATURE_REGISTER.map((f) => f.feature)).toEqual([...FEATURES]);
    for (const f of FEATURE_REGISTER) {
      expect(f.target && f.evidence && f.scope).toBeTruthy();
      expect(f.scale.source).toBe("hypothetical"); // the original assigns no MS address per feature
      expect(["original", "hypothetical"]).toContain(f.interval.source);
      expect(["original", "hypothetical"]).toContain(f.transplant.source);
    }
    expect(FEATURE_REGISTER.find((f) => f.feature === "C20")!.transplant.source).toBe("original");
    expect(FIVE_S_KEYS).toEqual(["scale", "size", "speed", "structure", "sensitivity"]);
  });
  it("unresolved relations need no warrant; supported ones need all of it", () => {
    expect(relationProblems({ fromShape: "a", fromMs: ["MS2"], toShape: "b", toMs: ["MS4"], kind: "causal_contribution", status: "unresolved" })).toEqual([]);
    expect(relationProblems({ fromShape: "a", fromMs: ["MS2"], toShape: "b", toMs: ["MS4"], kind: "causal_contribution", status: "contradicted" })).toContain("coupling_record_required");
  });
  it("MS9/MS10 is hypothetical unless documented; chains are read link by link", () => {
    expect(relationIsHypothetical({ fromMs: ["MS6"], toMs: ["MS10"] })).toBe(true);
    expect(relationIsHypothetical({ fromMs: ["MS6"], toMs: ["MS10"], documented: true })).toBe(false);
    expect(chainReading([{ status: "supported" }, { status: "supported" }])).toBe("supported_link_by_link");
    expect(chainReading([{ status: "supported" }, { status: "not_observed" }])).toBe("unresolved");
    expect(chainReading([{ status: "contradicted" }, { status: "supported" }])).toBe("contradicted_link");
  });
  it("keeps quantum hardware, classical simulation and software circuits apart", () => {
    expect(executionLabel({ substrate: "quantum", execution: "classical_simulation" })).toBe("classical simulation of quantum");
    expect(substrateRunProblems({ feature: "C20", task: "t", substrate: "quantum", execution: "software_circuit", outcome: "unresolved", interval: "i", disturbances: "d" })).toContain("quantum_software_is_classical_simulation");
    expect(substrateRunProblems({ feature: "C20", task: "t", substrate: "biological", execution: "classical_simulation", outcome: "unresolved", interval: "i", disturbances: "d" })).toContain("biological_model_is_not_a_biological_run");
  });
});
