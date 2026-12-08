import { beforeAll, describe, expect, it } from "vitest";
import { call, q } from "./helpers";
import { verifyLedger } from "@/lib/rcs/ledger";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Invs from "@/app/api/v1/atlas/investigations/route";
import * as InvOne from "@/app/api/v1/atlas/investigations/[id]/route";
import * as Claims from "@/app/api/v1/atlas/investigations/[id]/claims/route";
import * as Deps from "@/app/api/v1/atlas/investigations/[id]/dependencies/route";
import * as Lab from "@/app/api/v1/atlas/lab/route";
import { RDT_BOOK, TABLE6_BOOK, TABLE7_BOOK } from "@/lib/atlas/core";

// Book VI with fictional members and constructed investigations. No quantum processor is used.
const PW = "rcs-phase8-password";
const ck: Record<string, string> = {};
type Opts = NonNullable<Parameters<typeof call>[1]>;
const callM = (mod: Record<string, unknown>, opts: Opts = {}) => {
  const method = opts.method ?? (opts.body !== undefined ? "POST" : "GET");
  return call(mod[method], { ...opts, method });
};
const as = (who: string, mod: Record<string, unknown>, opts: Opts = {}) => callM(mod, { ...opts, cookie: ck[who] });

async function member(handle: string) {
  const r = await callM(Signup, { body: { email: `${handle}@p8.test`, password: PW, displayName: `Dr ${handle}`, handle, affiliation: null } });
  expect(r.status).toBe(201);
  const login = await callM(Login, { body: { email: `${handle}@p8.test`, password: PW } });
  ck[handle] = (login.res.headers.get("set-cookie") ?? "").split(";")[0];
}

const inv = (code: string) => ({
  code, targetService: "Unstructured search over eight candidates", technologyContrast: "Classical exhaustive vs simulated noisy Grover",
  task: "Return the marked item", intervalLabel: "Twelve cycles", boundary: "Constructed lab, one controller",
});
let id = "";

beforeAll(async () => {
  for (const h of ["p8-a", "p8-b"]) await member(h);
});

describe("investigations", () => {
  it("members only", async () => {
    expect((await callM(Invs)).status).toBe(401);
  });
  it("opens a constructed investigation; hardware execution is refused; codes are unique", async () => {
    const r = await as("p8-a", Invs, { body: { ...inv("QA-1"), quantumExecution: "classical_simulation" } });
    expect(r.status).toBe(201);
    id = r.json.id;
    expect((await as("p8-a", Invs, { body: { ...inv("QA-HW"), quantumExecution: "hardware" } })).status).toBe(400);
    expect((await as("p8-a", Invs, { body: { ...inv("QA-REAL"), dataKind: "real" } })).status).toBe(400);
    expect((await as("p8-b", Invs, { body: inv("QA-1") })).status).toBe(409);
    const list = await as("p8-b", Invs);
    expect(list.json.investigations.map((x: { code: string }) => x.code)).toContain("QA-1");
  });
  it("stores no person score, rank or quantum-tested flag", async () => {
    const cols = await q<{ column_name: string }>(`select column_name from information_schema.columns where table_name like 'qa\\_%'`);
    expect(cols.filter((c) => /(score|rank|risk|blacklist|tested|verified|hardware)/.test(c.column_name))).toEqual([]);
  });
  it("unknown id → 404", async () => {
    expect((await as("p8-a", InvOne, { params: { id: "00000000-0000-0000-0000-000000000000" } })).status).toBe(404);
    expect((await as("p8-a", InvOne, { params: { id: "nope" } })).status).toBe(404);
  });
});

describe("claims", () => {
  it("unresolved needs nothing; supported presence needs evidence and address", async () => {
    expect((await as("p8-a", Claims, { params: { id }, body: { feature: "C05", kind: "presence", status: "unresolved" } })).status).toBe(201);
    const bad = await as("p8-a", Claims, { params: { id }, body: { feature: "C10", kind: "presence", status: "supported" } });
    expect([bad.status, bad.json.error]).toEqual([422, "evidence_required"]);
    expect((await as("p8-a", Claims, { params: { id }, body: { feature: "C10", kind: "presence", status: "supported", evidence: "Equal requests, one refused (constructed)", ms: "MS6" } })).status).toBe(201);
    expect((await as("p8-a", Claims, { params: { id }, body: { feature: "C11", kind: "presence", status: "supported", evidence: "Same score intervention", ms: "MS7" } })).status).toBe(201);
  });
  it("retention and expiration rules", async () => {
    const ret = await as("p8-a", Claims, { params: { id }, body: { feature: "C20", kind: "retention", status: "supported", evidence: "x", ms: "MS4" } });
    expect([ret.status, ret.json.error]).toEqual([422, "baseline_required"]);
    const exp = { feature: "C15", kind: "expiration", status: "supported", evidence: "x", ms: "MS7", previousPositive: "Cycle 3 A window", withdrawal: "Funded release" };
    expect((await as("p8-a", Claims, { params: { id }, body: { ...exp, rivalsExcluded: ["invisibility"] } })).json.error).toBe("rivals_not_excluded");
    expect((await as("p8-a", Claims, { params: { id }, body: { ...exp, rivalsExcluded: ["invisibility", "inactivity", "displacement"] } })).status).toBe(201);
  });
  it("register reading is per feature, never a score, and flags C10/C11 shared input", async () => {
    const r = await as("p8-b", InvOne, { params: { id } });
    expect(r.status).toBe(200);
    expect(r.json.register.rows).toHaveLength(20);
    expect(r.json.register.notes).toEqual(["no_composite_score", "c10_c11_shared_input"]);
    expect(r.json.register.rows.find((x: { feature: string }) => x.feature === "C15").expiration).toBe("supported");
    expect(JSON.stringify(r.json.register)).not.toMatch(/"score"/);
  });
});

describe("dependencies", () => {
  it("an inaccessible address cannot carry assessments; reading never fills unknowns", async () => {
    const bad = await as("p8-a", Deps, { params: { id }, body: { ms: "MS9", description: "Off-site power", accessible: false, replaceable: "no" } });
    expect([bad.status, bad.json.error]).toEqual([422, "inaccessible_not_assessed"]);
    expect((await as("p8-a", Deps, { params: { id }, body: { ms: "MS9", description: "Off-site power", accessible: false } })).status).toBe(201);
    expect((await as("p8-a", Deps, { params: { id }, body: { ms: "MS0", description: "Photon source", sharedRoot: true, evidenceQuality: "stipulated" } })).status).toBe(201);
    expect((await as("p8-a", Deps, { params: { id }, body: { ms: "MS6", description: "Remote credential", replaceable: "yes", contractual: "yes" } })).status).toBe(201);
    const a = (await as("p8-a", InvOne, { params: { id } })).json.atlas as { ms: string; reading: string; hypothetical: boolean }[];
    const m = Object.fromEntries(a.map((x) => [x.ms, x]));
    expect(m.MS0.reading).toBe("shared_root");
    expect(m.MS6.reading).toBe("replaceable_if_authorised");
    expect(m.MS9.reading).toBe("inaccessible");
    expect(m.MS9.hypothetical).toBe(true);
    expect(m.MS1.reading).toBe("not_recorded");
  });
});

describe("lab and ledger", () => {
  it("lab reproduces the book and labels execution as classical simulation", async () => {
    const r = await as("p8-b", Lab);
    expect(r.status).toBe(200);
    expect(r.json.execution).toBe("classical_simulation");
    expect(r.json.quantum.evaluations).toBe(224);
    expect(r.json.p.noise).toEqual(TABLE6_BOOK.noise);
    expect(r.json.t).toEqual(TABLE7_BOOK);
    expect(r.json.rdt).toEqual(RDT_BOOK);
    expect(JSON.stringify(r.json)).not.toMatch(/quantum[-_ ]?(tested|verified)/i);
  });
  it("every write is on the hash chain and verifies", async () => {
    const types = await q<{ record_type: string }>(`select distinct record_type from rcs_ledger where record_type like 'qa\\_%'`);
    expect(types.map((t) => t.record_type).sort()).toEqual(["qa_claim", "qa_dependency", "qa_investigation"]);
    const v = await verifyLedger();
    expect(v.chainIntact).toBe(true);
    expect(v.mismatches).toEqual([]);
  });
});
