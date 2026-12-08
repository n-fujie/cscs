import "server-only";
import type { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import { fitsCaps } from "@/lib/guarantee/sim";
import { recordDenial } from "@/lib/recourse/store";
import type { AllocationSchema, CostSchema, GuarantorSchema } from "@/lib/validation";

export type GuarantorRow = {
  id: string;
  name: string;
  cap_total_yen: string;
  cap_per_case_yen: string;
  term_months: number;
  reserve_yen: string;
  active_yen: string;
  claimed_yen: string;
};

export async function listGuarantors(orgId: string): Promise<GuarantorRow[]> {
  return q<GuarantorRow>(
    `select g.id, g.name, g.cap_total_yen, g.cap_per_case_yen, g.term_months, g.reserve_yen,
            coalesce(sum(a.amount_yen) filter (where a.status = 'active'), 0) active_yen,
            coalesce(sum(a.claim_yen) filter (where a.status = 'claimed'), 0) claimed_yen
       from guarantors g left join guarantee_allocations a on a.guarantor_id = g.id and a.org_id = g.org_id
      where g.org_id = $1 group by g.id order by g.created_at`,
    [orgId],
  );
}

export async function createGuarantor(orgId: string, userId: string, g: z.infer<typeof GuarantorSchema>) {
  const row = await q1<{ id: string }>(
    `insert into guarantors (org_id, name, cap_total_yen, cap_per_case_yen, term_months, reserve_yen) values ($1,$2,$3,$4,$5,$6) returning id`,
    [orgId, g.name, g.capTotalYen, g.capPerCaseYen, g.termMonths, g.reserveYen],
  );
  await audit({ actorId: userId, orgId, action: "guarantor.create", targetType: "guarantor", targetId: row!.id });
  return row!;
}

export type AllocationRow = {
  id: string;
  guarantor_id: string;
  guarantor_name: string;
  case_id: string;
  ref_code: string;
  amount_yen: string;
  term_end: string;
  status: string;
  claim_yen: string | null;
  loss_split: unknown;
};

export async function listAllocations(orgId: string, caseId?: string): Promise<AllocationRow[]> {
  return q<AllocationRow>(
    `select a.id, a.guarantor_id, g.name guarantor_name, a.case_id, c.ref_code, a.amount_yen, to_char(a.term_end,'YYYY-MM-DD') term_end,
            a.status, a.claim_yen, a.loss_split
       from guarantee_allocations a join guarantors g on g.id = a.guarantor_id join cases c on c.id = a.case_id
      where a.org_id = $1 and ($2::uuid is null or a.case_id = $2) order by a.created_at desc`,
    [orgId, caseId ?? null],
  );
}

/**
 * Allocates a (simulated) guarantee. The guarantor row is locked so two concurrent requests
 * cannot both slip under the cap. The idempotency key makes a retried request return the
 * original allocation instead of creating a second one.
 */
export async function allocate(orgId: string, userId: string, a: z.infer<typeof AllocationSchema>): Promise<{ id: string; replayed: boolean }> {
  const r = await allocateTx(orgId, userId, a);
  if ("denied" in r) {
    // The denial is recorded outside the failed transaction so it is reported, then refused.
    await recordDenial(orgId, userId, a.guarantorId, a.caseId, r.denied, a.amountYen);
    throw new ApiError(409, r.denied === "headroom" ? "reserve_headroom" : "sponsor_exited");
  }
  return r;
}

async function allocateTx(orgId: string, userId: string, a: z.infer<typeof AllocationSchema>): Promise<{ id: string; replayed: boolean } | { denied: "headroom" | "sponsor_exit" }> {
  return tx(async (c) => {
    const existing = await c.query<{ id: string; guarantor_id: string; case_id: string; amount_yen: string }>(
      `select id, guarantor_id, case_id, amount_yen from guarantee_allocations where org_id = $1 and idempotency_key = $2`,
      [orgId, a.idempotencyKey],
    );
    if (existing.rows[0]) {
      const e = existing.rows[0];
      if (e.guarantor_id !== a.guarantorId || e.case_id !== a.caseId || Number(e.amount_yen) !== a.amountYen) {
        throw new ApiError(409, "idempotency_mismatch");
      }
      return { id: e.id, replayed: true };
    }
    const g = await c.query<{ cap_total_yen: string; cap_per_case_yen: string; exited_at: string | null }>(
      `select cap_total_yen, cap_per_case_yen, exited_at from guarantors where org_id = $1 and id = $2 for update`,
      [orgId, a.guarantorId],
    );
    if (!g.rows[0]) throw new ApiError(404, "guarantor_not_found");
    const cs = await c.query(`select 1 from cases where org_id = $1 and id = $2`, [orgId, a.caseId]);
    if (!cs.rowCount) throw new ApiError(404, "case_not_found");
    // Recourse After Approval §2: no new commitment after a sponsor exit; with recorded liquidity, B − E must cover the new cap.
    if (g.rows[0].exited_at) return { denied: "sponsor_exit" as const };
    const liq = await c.query<{ rows: string; liquid: string; outstanding: string }>(
      `select (select count(*) from guarantor_funding where guarantor_id = $1) rows,
              (select coalesce(sum(amount_yen),0) from guarantor_funding where guarantor_id = $1)
                - (select coalesce(sum(claim_yen),0) from guarantee_allocations where guarantor_id = $1 and status = 'claimed') liquid,
              (select coalesce(sum(amount_yen),0) from guarantee_allocations where guarantor_id = $1 and status = 'active') outstanding`,
      [a.guarantorId],
    );
    const L = liq.rows[0];
    if (Number(L.rows) > 0 && Number(L.liquid) - Number(L.outstanding) < a.amountYen) return { denied: "headroom" as const };
    const sums = await c.query<{ total: string; for_case: string }>(
      `select coalesce(sum(amount_yen),0) total, coalesce(sum(amount_yen) filter (where case_id = $3),0) for_case
         from guarantee_allocations where org_id = $1 and guarantor_id = $2 and status = 'active'`,
      [orgId, a.guarantorId, a.caseId],
    );
    const verdict = fitsCaps({
      amountYen: a.amountYen,
      capPerCaseYen: Number(g.rows[0].cap_per_case_yen),
      capTotalYen: Number(g.rows[0].cap_total_yen),
      activeTotalYen: Number(sums.rows[0].total),
      activeForCaseYen: Number(sums.rows[0].for_case),
    });
    if (verdict !== "ok") throw new ApiError(422, "cap_exceeded", verdict === "per_case" ? "per-case cap exceeded" : "total cap exceeded", { cap: verdict });
    const { rows } = await c.query<{ id: string }>(
      `insert into guarantee_allocations (org_id, guarantor_id, case_id, amount_yen, term_end, idempotency_key, created_by)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [orgId, a.guarantorId, a.caseId, a.amountYen, a.termEnd, a.idempotencyKey, userId],
    );
    await audit({ actorId: userId, orgId, action: "guarantee.allocate", targetType: "allocation", targetId: rows[0].id, detail: { amountYen: a.amountYen } }, c);
    return { id: rows[0].id, replayed: false };
  });
}

/** Release, or claim a loss. A claim can never exceed the guaranteed amount. */
export async function updateAllocation(orgId: string, userId: string, id: string, action: "release" | "claim", claimYen?: number) {
  await tx(async (c) => {
    const { rows } = await c.query<{ status: string; amount_yen: string; reserve_yen: string }>(
      `select a.status, a.amount_yen, g.reserve_yen from guarantee_allocations a join guarantors g on g.id = a.guarantor_id
        where a.org_id = $1 and a.id = $2 for update of a`,
      [orgId, id],
    );
    const a = rows[0];
    if (!a) throw new ApiError(404, "not_found");
    if (a.status !== "active") throw new ApiError(409, "not_active");
    if (action === "release") {
      await c.query(`update guarantee_allocations set status = 'released', released_at = now() where org_id = $1 and id = $2`, [orgId, id]);
    } else {
      const claim = claimYen ?? 0;
      if (claim > Number(a.amount_yen)) throw new ApiError(422, "claim_exceeds_guarantee");
      const fromReserve = Math.min(claim, Number(a.reserve_yen));
      const split = { fromReserveYen: fromReserve, fromGuarantorYen: claim - fromReserve };
      await c.query(
        `update guarantee_allocations set status = 'claimed', claim_yen = $3, loss_split = $4, claimed_at = now() where org_id = $1 and id = $2`,
        [orgId, id, claim, JSON.stringify(split)],
      );
    }
    await audit({ actorId: userId, orgId, action: `guarantee.${action}`, targetType: "allocation", targetId: id, detail: claimYen !== undefined ? { claimYen } : {} }, c);
  });
}

export type CostRow = { id: string; case_id: string | null; kind: string; amount_yen: string; provided_by: string | null; borne_by: string | null; benefited: string | null; decision_holder: string | null; new_dependency: string | null; persistence_condition: string | null; data_kind: string; created_at: string };

export async function listCosts(orgId: string, caseId?: string): Promise<CostRow[]> {
  return q<CostRow>(`select * from cost_records where org_id = $1 and ($2::uuid is null or case_id = $2) order by created_at desc`, [orgId, caseId ?? null]);
}

export async function addCost(orgId: string, userId: string, cst: z.infer<typeof CostSchema>) {
  if (cst.caseId) {
    const ok = await q1(`select 1 from cases where org_id = $1 and id = $2`, [orgId, cst.caseId]);
    if (!ok) throw new ApiError(404, "case_not_found");
  }
  const row = await q1<{ id: string }>(
    `insert into cost_records (org_id, case_id, kind, amount_yen, provided_by, borne_by, benefited, decision_holder, new_dependency, persistence_condition, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
    [orgId, cst.caseId ?? null, cst.kind, cst.amountYen, cst.providedBy, cst.borneBy, cst.benefited, cst.decisionHolder, cst.newDependency, cst.persistenceCondition, userId],
  );
  await audit({ actorId: userId, orgId, action: "cost.create", targetType: "cost", targetId: row!.id });
  return row!;
}
