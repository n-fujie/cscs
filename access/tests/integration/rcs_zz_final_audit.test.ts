import { beforeAll, describe, expect, it } from "vitest";
import { call, q, q1 } from "./helpers";
import * as Login from "@/app/api/v1/auth/login/route";
import * as Signup from "@/app/api/v1/rcs/signup/route";
import * as Resources from "@/app/api/v1/constitution/resources/route";
import * as Certs from "@/app/api/v1/constitution/resources/[id]/certificates/route";
import * as Commits from "@/app/api/v1/constitution/resources/[id]/commitments/route";
import * as PoCases from "@/app/api/v1/protection/cases/route";
import * as Restrictions from "@/app/api/v1/protection/cases/[id]/restrictions/route";
import * as Reviews from "@/app/api/v1/protection/restrictions/[id]/reviews/route";
import { NextRequest } from "next/server";
import { clientKey } from "@/lib/rcs/security";

// Final audit: connections found missing between books. Runs after the phase files (shared database).
const PW = "rcs-final-audit-password";
let ck = "", ckB = "";
async function member(h: string) {
  expect((await call(Signup.POST, { body: { email: `${h}@fa.test`, password: PW, displayName: `Dr ${h}`, handle: h, affiliation: null } })).status).toBe(201);
  return ((await call(Login.POST, { body: { email: `${h}@fa.test`, password: PW } })).res.headers.get("set-cookie") ?? "").split(";")[0];
}
beforeAll(async () => {
  ck = await member("fa-a");
  ckB = await member("fa-b");
});

describe("Book IV restriction × Book VII commitment", () => {
  let pool = "", rid = "";
  const period = new Date(Date.now() + 86_400_000).toISOString();
  const draw = (key: string, channel?: string) => call(Commits.POST, { cookie: ck, params: { id: pool }, body: { periodStart: period, amount: 1000, purpose: "Bridge payment (synthetic)", idempotencyKey: key, ...(channel ? { channel } : {}) } });
  beforeAll(async () => {
    const r = await call(Resources.POST, { cookie: ck, body: { code: "POOL-FA", name: "Synthetic pool", kind: "financial_pool", unit: "JPY", physicalRef: "synthetic/pool/fa", institutionCode: "RCS" } });
    expect(r.status).toBe(201);
    pool = r.json.id;
    await call(Certs.POST, { cookie: ck, params: { id: pool }, body: { periodStart: new Date().toISOString(), periodEnd: new Date(Date.now() + 7 * 86_400_000).toISOString(), available: 100000, verifiedBy: "Pool steward", method: "Synthetic balance check", staleAfter: new Date(Date.now() + 3 * 86_400_000).toISOString() } });
    // Through the Book IV API, so the case and restriction are on the ledger like any other.
    const c = await call(PoCases.POST, { cookie: ck, body: { code: "PO-FA", operation: "Transfer from the pool", endpoint: "Transfer not authorised by contract v1", boundary: "Pool, two offices", horizon: "30 days", ruleVersion: "v1" } });
    expect(c.status).toBe(201);
    const rs = await call(Restrictions.POST, { cookie: ck, params: { id: c.json.id }, body: {
      channel: "channel-fa", scope: "fund_transfer", ground: "contract_breach", evidence: "Instruction outside contract (fictional)", authority: "Rule 4; fund office",
      decidedOffice: "Fund office", concernsOffice: "Treasurer", alternativeRoute: "Staffed desk pays ordinary support",
      reviewDue: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) } });
    expect(rs.status).toBe(201);
    rid = rs.json.id;
  });
  it("a draw on a pool names its executing channel", async () => {
    expect((await draw("fa-1")).json.error).toBe("channel_required");
  });
  it("an active fund_transfer restriction on that channel blocks the draw, names the alternative route, and the refusal is kept", async () => {
    const r = await draw("fa-2", "channel-fa");
    expect(r.status).toBe(409);
    expect(r.json.error).toBe("channel_restricted");
    expect(JSON.stringify(r.json)).toMatch(/Staffed desk pays ordinary support/);
    expect(await q(`select 1 from audit_logs where action = 'cx.commitment.refused_restricted_channel' and target_id = $1`, [rid])).toHaveLength(1);
  });
  it("another channel is unaffected; lifting the restriction reopens the channel", async () => {
    expect((await draw("fa-3", "channel-other")).status).toBe(201);
    expect((await call(Reviews.POST, { cookie: ckB, params: { id: rid }, body: { outcome: "lift", reason: "Instruction withdrawn", reviewerOffice: "Independent panel" } })).status).toBe(201);
    const r = await draw("fa-4", "channel-fa");
    expect(r.status).toBe(201);
    expect((await q1<{ channel: string }>(`select channel from cx_commitments where id = $1`, [r.json.id]))!.channel).toBe("channel-fa");
  });
});

describe("security: rate-limit keys never hold a client address", () => {
  const req = (ip: string) => new NextRequest("http://localhost:3020/api/test", { headers: { "x-forwarded-for": ip } });
  it("the key is a salted hash; the same address maps to the same key on one day, different addresses differ", async () => {
    const a = await clientKey(req("203.0.113.7")), b = await clientKey(req("203.0.113.7")), c = await clientKey(req("203.0.113.8"));
    expect(a).toMatch(/^c:[0-9a-f]{32}$/);
    expect(a).not.toContain("203.0.113");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
  it("with today's salt deleted, the same address gets an unlinkable key", async () => {
    const a = await clientKey(req("203.0.113.9"));
    await q(`delete from rcs_rate_salts where day = current_date`);
    expect(await clientKey(req("203.0.113.9"))).not.toBe(a);
  });
});
