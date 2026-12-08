import { describe, expect, it } from "vitest";
import * as K from "@/lib/atlas/core";

// Book VI: every constructed countermodel must reproduce the book's published numbers exactly.
// All of this is classical computation; nothing here ran on a quantum processor.
describe("labels", () => {
  it("every quantum figure is a classical simulation", () => {
    expect(K.EXECUTION).toBe("classical_simulation");
    expect(K.experimentQ().execution).toBe("classical_simulation");
  });
});

describe("Experiment Q (Table 3)", () => {
  const q = K.experimentQ();
  it("224 evaluations, all trace/PSD/closed-form checks pass", () => {
    expect(q.evaluations).toBe(224);
    expect(q.allChecks).toBe(true);
    expect(q.iterations).toEqual({ 3: 2, 4: 3, 5: 4 });
  });
  it("means match the book to six decimals", () => {
    for (const n of K.QUBITS) q.means[n].forEach((v, i) => expect(v).toBeCloseTo(K.TABLE3[n][i], 6));
  });
  it("classical and spiking comparators return all eight marks", () => {
    expect(q.classical).toBe(8);
    expect(q.spiking).toBe(8);
  });
  it("density matrix stays a state at λ = 0.3", () => {
    const r = K.groverDensity(4, 5, 0.3);
    expect(r.trace).toBeCloseTo(1, 10);
    expect(r.psd).toBe(true);
    expect(r.p).toBeCloseTo(K.groverClosedForm(16, 0.3), 9);
  });
});

describe("Experiment P (Tables 5, 6)", () => {
  const p = K.experimentP();
  it("4,032 trajectories, money conserved", () => {
    expect(p.trajectories).toBe(4032);
    expect(p.cycles).toBe(4032 * 12);
    expect(p.conserved).toBe(true);
  });
  it("Table 5 reproduced", () => {
    for (const r of K.REGIMES) {
      const { output, ...rest } = K.TABLE5_BOOK[r];
      const { output: o, n: _n, ...got } = p.byRegime[r];
      expect(got).toEqual(rest);
      expect(Number(o.toFixed(3))).toBe(output);
    }
  });
  it("Table 6 reproduced", () => {
    expect(p.noise).toEqual(K.TABLE6_BOOK.noise);
    expect(p.cost).toEqual(K.TABLE6_BOOK.cost);
  });
  it("signature cycles and parity checks", () => {
    expect(p.signatureCycles).toBe(14700);
    expect(p.signatureAdequate).toBe(4620);
    expect([p.parity.managerSame, p.parity.managerPairs]).toEqual([2016, 2016]);
    expect([p.parity.spikeSame, p.parity.spikePairs]).toEqual([576, 576]);
    expect([p.parity.adminOutputEqual, p.parity.adminCycles]).toEqual([8064, 8064]);
    expect(p.parity.adminProbeDiffer).toBe(7392);
    expect(p.noRoleCapital).toEqual({ n: 168, endA: 136 });
  });
});

describe("Experiments T, E, B, S, remote, RDT", () => {
  it("Table 7", () => expect(K.experimentT()).toEqual(K.TABLE7_BOOK));
  it("Table 8 and blocked entry", () => {
    const e = K.experimentE();
    expect(e.trajectories).toBe(96);
    for (const s of K.E_SCHEDULES) {
      const { blockedEndCommon, ...rest } = e.rows[s];
      expect(rest).toEqual(K.TABLE8_BOOK[s]);
      expect(blockedEndCommon).toBe(0);
    }
    expect(e.example.stable.routes.every((r) => r === "private")).toBe(true);
    expect(e.example.both.outputs[11]).toBe(20);
  });
  it("Experiment B", () => {
    const b = K.experimentB();
    expect(b.replayAll).toBe(48);
    expect(b.copiesWithoutConsent).toBe(16);
    expect(b.sharedCopyWithoutConsent).toBe(0);
    expect(b.timeConserved && b.upkeepConserved).toBe(true);
    expect(b.cases).toBe(128);
  });
  it("Experiment S: 0 without authorisation, 7 with", () => {
    const s = K.experimentS();
    expect(s.records).toHaveLength(22);
    expect(s.withoutAuthorisation).toBe(0);
    expect(s.withAuthorisation).toBe(7);
  });
  it("light delay 499 s and 2495 s round trips miss a 900 s deadline only remotely at 2.5 AU", () => {
    const r = K.remoteDelay();
    expect(r).toHaveLength(4);
    const remote = r.filter((x) => x.mode === "remote");
    expect(Math.round(remote[0].seconds)).toBe(499);
    expect(Math.round(remote[1].seconds)).toBe(2495);
    expect(remote.map((x) => x.meetsDeadline)).toEqual([true, false]);
    expect(r.filter((x) => x.mode === "local_interlock").every((x) => x.meetsDeadline)).toBe(true);
  });
  it("RDT witness", () => expect(K.rdtWitness()).toEqual(K.RDT_BOOK));
});

describe("claims and register", () => {
  it("unresolved needs nothing; supported needs evidence and an address", () => {
    expect(K.claimProblems({ kind: "presence", status: "unresolved" })).toEqual([]);
    expect(K.claimProblems({ kind: "presence", status: "supported" })).toEqual(["evidence_required", "address_required"]);
  });
  it("retention needs baseline, perturbation, renewed observation", () => {
    expect(K.claimProblems({ kind: "retention", status: "supported", evidence: "x", ms: "MS4" })).toEqual(["baseline_required", "perturbation_required", "renewed_observation_required"]);
  });
  it("expiration needs previous positive, withdrawal and all three rivals excluded", () => {
    const base = { kind: "expiration" as const, status: "supported" as const, evidence: "x", ms: "MS7", previousPositive: "p", withdrawal: "w" };
    expect(K.claimProblems({ ...base, rivalsExcluded: ["invisibility", "inactivity"] })).toEqual(["rivals_not_excluded"]);
    expect(K.claimProblems({ ...base, rivalsExcluded: [...K.EXPIRY_RIVALS] })).toEqual([]);
  });
  it("register: latest claim wins, unknown stays unresolved, no composite score, C10/C11 flagged", () => {
    const r = K.registerReading([
      { feature: "C10", kind: "presence", status: "contradicted", created_at: "2026-01-01" },
      { feature: "C10", kind: "presence", status: "supported", created_at: "2026-01-02" },
      { feature: "C11", kind: "presence", status: "supported", created_at: "2026-01-01" },
    ]);
    expect(r.rows).toHaveLength(20);
    expect(r.rows.find((x) => x.feature === "C10")!.presence).toBe("supported");
    expect(r.rows.find((x) => x.feature === "C01")!.presence).toBe("unresolved");
    expect(r.notes).toEqual(["no_composite_score", "c10_c11_shared_input"]);
    expect(Object.keys(r)).not.toContain("score");
  });
  it("dependency reading: unknown is not recorded, shared root ends service, MS9/10 hypothetical", () => {
    const a = K.dependencyReading([
      { ms: "MS0", accessible: true, replaceable: "yes", shared_root: true },
      { ms: "MS2", accessible: true, replaceable: "yes", shared_root: false },
      { ms: "MS3", accessible: true, replaceable: "no", shared_root: false },
      { ms: "MS6", accessible: false, replaceable: "unresolved", shared_root: false },
      { ms: "MS7", accessible: true, replaceable: "unresolved", shared_root: false },
    ]);
    const m = Object.fromEntries(a.map((x) => [x.ms, x]));
    expect(m.MS0.reading).toBe("shared_root");
    expect(m.MS1.reading).toBe("not_recorded");
    expect(m.MS2.reading).toBe("replaceable_if_authorised");
    expect(m.MS3.reading).toBe("irreplaceable");
    expect(m.MS6.reading).toBe("inaccessible");
    expect(m.MS7.reading).toBe("unresolved");
    expect(a.filter((x) => x.hypothetical).map((x) => x.ms)).toEqual(["MS9", "MS10"]);
  });
});
