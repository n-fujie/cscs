import { describe, expect, it } from "vitest";
import { legitimacyChecks, type TallyInput } from "@/lib/rcs/governance";
import { independenceIssues, summarise } from "@/lib/rcs/verification";
import { timeState } from "@/lib/rcs/credit";
import { canonical, contentHash, entryHash, GENESIS } from "@/lib/rcs/ledger";
import { toCsv } from "@/lib/rcs/privacy";
import { DIMENSIONS, PARAMS } from "@/lib/rcs/constants";
import { EvidenceSchema, ProposalSchema, WorkSchema } from "@/lib/rcs/validation";
import { readFileSync } from "node:fs";

const v = (outcome: string, affiliation: string | null, id: string, independent = true, status = "active") => ({ outcome, affiliation, verifier_id: id, independent, status });

describe("collective verification summary", () => {
  it("one verifier, however senior, cannot make a claim supported", () => {
    expect(summarise([v("supports", "Big University", "a")]).state).toBe("single_verifier_only");
  });
  it("two supporters from one affiliation are not enough", () => {
    expect(summarise([v("supports", "Lab X", "a"), v("supports", "lab x ", "b")]).state).toBe("inconclusive");
  });
  it("two independent supporters from two groups make it supported", () => {
    expect(summarise([v("supports", "Lab X", "a"), v("supports", null, "b")]).state).toBe("supported");
  });
  it("non-independent approvals never count, however many", () => {
    const many = Array.from({ length: 20 }, (_, i) => v("supports", `Org ${i}`, `x${i}`, false));
    const s = summarise(many);
    expect(s.state).toBe("no_independent_verification");
    expect(s.nonIndependent).toBe(20);
  });
  it("withdrawn and excluded verifications do not count", () => {
    expect(summarise([v("supports", "A", "a"), v("supports", "B", "b", true, "excluded")]).state).toBe("single_verifier_only");
  });
  it("support and non-support together are contested", () => {
    expect(summarise([v("supports", "A", "a"), v("does_not_support", "B", "b")]).state).toBe("contested");
  });
});

describe("independence rules", () => {
  const base = { isOwner: false, isContributor: false, isRequester: false, coiDeclared: false, reciprocal: false, priorChecksOfOwner: 0, accountAgeDays: 100 };
  it("a clean verifier is independent", () => expect(independenceIssues(base)).toEqual([]));
  it("flags owner, contributor, requester, conflict, reciprocity, rotation and new accounts", () => {
    expect(independenceIssues({ ...base, isOwner: true, isContributor: true, isRequester: true, coiDeclared: true, reciprocal: true, priorChecksOfOwner: PARAMS.rotationLimit, accountAgeDays: 1 }))
      .toEqual(["owner", "contributor", "requester", "coi_declared", "reciprocal", "rotation_limit", "new_account"]);
  });
});

describe("rule-change legitimacy", () => {
  const now = new Date("2026-12-10T00:00:00Z");
  const past = new Date("2026-12-01T00:00:00Z");
  const yes = (voter: string, affiliation: string | null = null) => ({ voter, choice: "yes", affiliation });
  const ok: TallyInput = { now, windowEndsAt: past, members: 10, votes: [yes("a"), yes("b"), yes("c")], proposer: "a", objections: [], openAppeals: 0 };
  const failed = (t: typeof ok) => legitimacyChecks(t).filter((c) => !c.passed).map((c) => c.check);

  it("passes when every condition holds", () => expect(failed(ok)).toEqual([]));
  it("a simple majority is not enough", () => {
    expect(failed({ ...ok, votes: [yes("a"), yes("b"), yes("c"), { voter: "d", choice: "no", affiliation: null }, { voter: "e", choice: "no", affiliation: null }] })).toContain("supermajority");
  });
  it("unanimity cannot shortcut the deliberation period", () => expect(failed({ ...ok, windowEndsAt: new Date("2026-12-20T00:00:00Z") })).toContain("deliberation_period"));
  it("needs a quorum", () => expect(failed({ ...ok, votes: [yes("a"), yes("b")] })).toContain("quorum"));
  it("quorum grows with membership", () => expect(failed({ ...ok, members: 100 })).toContain("quorum"));
  it("an unanswered objection blocks adoption", () => expect(failed({ ...ok, objections: [{ id: "o", answered: false }] })).toContain("objections_answered"));
  it("an open appeal blocks adoption", () => expect(failed({ ...ok, openAppeals: 1 })).toContain("no_open_appeals"));
  it("one affiliation cannot carry the vote alone", () => {
    expect(failed({ ...ok, votes: [yes("a", "Funder Inc"), yes("b", "Funder Inc"), yes("c", "funder inc")] })).toContain("no_affiliation_concentration");
  });
  it("the proposer's own vote is not support", () => expect(failed({ ...ok, votes: [yes("a"), { voter: "b", choice: "abstain", affiliation: null }, { voter: "c", choice: "abstain", affiliation: null }] })).toContain("support_beyond_proposer"));
});

describe("credit states", () => {
  const now = new Date("2030-01-01T00:00:00Z");
  it("an old basis expires; a missing one is not assessed", () => {
    expect(timeState(new Date("2025-01-01T00:00:00Z"), now, PARAMS.dimensionValidityDays).state).toBe("expired");
    expect(timeState(new Date("2029-06-01T00:00:00Z"), now, PARAMS.dimensionValidityDays).state).toBe("established");
    expect(timeState(null, now, 10).state).toBe("not_assessed");
  });
  it("covers the seven dimensions from the brief", () => expect(DIMENSIONS).toHaveLength(7));
  it("no RCS table has a score, rank or rating column", () => {
    const schema = readFileSync(new URL("../../db/schema.sql", import.meta.url), "utf8");
    const rcs = schema.slice(schema.indexOf("CSCS Research Credit Sharing"));
    expect(rcs).not.toMatch(/\b(score|rank|rating|reputation|karma|points)\s+(int|numeric|real|double|float|bigint)/i);
  });
});

describe("ledger hashing", () => {
  it("canonical JSON ignores key order and normalises dates", () => {
    expect(canonical({ b: 1, a: new Date("2026-01-01T00:00:00Z") })).toBe(canonical({ a: new Date("2026-01-01T00:00:00.000Z"), b: 1 }));
  });
  it("any change of content changes the hash", () => {
    expect(contentHash("evidence", { d: "x" })).not.toBe(contentHash("evidence", { d: "x " }));
  });
  it("entries depend on the previous entry", () => {
    expect(entryHash(GENESIS, "vote", "1", "c", "t", false)).not.toBe(entryHash("1".repeat(64), "vote", "1", "c", "t", false));
  });
});

describe("validation", () => {
  it("rejects malformed hashes", () => {
    expect(WorkSchema.safeParse({ kind: "paper", title: "t", visibility: "private", version: { sha256: "abc" } }).success).toBe(false);
  });
  it("defaults AI training to prohibited", () => {
    expect(WorkSchema.parse({ kind: "paper", title: "t", visibility: "private" }).aiTraining).toBe("prohibited");
  });
  it("a timestamp proof needs an authority and a time", () => {
    expect(EvidenceSchema.safeParse({ evidenceClass: "original", kind: "timestamp_proof", description: "d", acquisitionPath: "p", visibility: "private" }).success).toBe(false);
  });
  it("a rule amendment needs text, a reason and an impact assessment", () => {
    expect(ProposalSchema.safeParse({ kind: "amend", targetCode: "VER-1", title: "t", reason: "r", impactAssessment: "" }).success).toBe(false);
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formulas", () => {
    const csv = toCsv({ works: [{ id: "1", title: "=HYPERLINK(\"x\")", kind: "paper", visibility: "private", created_at: "2026" }], versions: [], evidence: [], contributions: [], verifications: [] } as never);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
