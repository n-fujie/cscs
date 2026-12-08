import "server-only";
import { z } from "zod";
import { q, q1, tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import type { SessionUser } from "@/lib/auth/session";

/**
 * Two-person rule for operator actions on accounts. One platform admin proposes, a different one approves,
 * then either executes within 7 days. The approver may not be the proposer or the account concerned. The
 * table is append-only (database trigger); the privilege log records which approved action each role or
 * disabled-state change belongs to, and a change made outside this path shows up there without one.
 */
export const ACTIONS = ["grant_platform_admin", "revoke_platform_admin", "disable_account", "enable_account"] as const;
export const ProposeSchema = z.object({ action: z.enum(ACTIONS), targetEmail: z.string().trim().toLowerCase().email().max(320), reason: z.string().trim().min(10).max(1000) });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Row = { id: string; action: (typeof ACTIONS)[number]; target_email: string; reason: string; proposed_by: string; approved_by: string | null; approved_at: Date | null; executed_at: Date | null; created_at: Date };

export async function listActions() {
  return q<Row>(`select * from rcs_admin_actions order by created_at desc limit 200`);
}

export async function propose(admin: SessionUser, p: z.infer<typeof ProposeSchema>) {
  const target = await q1<{ id: string }>(`select id from users where lower(email) = $1`, [p.targetEmail]);
  if (!target) throw new ApiError(404, "account_not_found");
  const r = await q<{ id: string }>(`insert into rcs_admin_actions (action, target_email, reason, proposed_by) values ($1,$2,$3,$4) returning id`, [p.action, p.targetEmail, p.reason, admin.email.toLowerCase()]);
  await audit({ actorId: admin.id, orgId: null, action: "platform.admin_action.propose", targetType: "rcs_admin_action", targetId: r[0].id, detail: { action: p.action } });
  return r[0];
}

async function row(id: string) {
  if (!UUID.test(id)) throw new ApiError(404, "action_not_found");
  const r = await q1<Row>(`select * from rcs_admin_actions where id = $1`, [id]);
  if (!r) throw new ApiError(404, "action_not_found");
  return r;
}

export async function approve(admin: SessionUser, id: string) {
  const a = await row(id);
  const me = admin.email.toLowerCase();
  if (a.approved_by) throw new ApiError(409, "already_approved");
  if (a.proposed_by === me) throw new ApiError(403, "second_person_required");
  if (a.target_email === me) throw new ApiError(403, "cannot_approve_own_account");
  await q(`update rcs_admin_actions set approved_by = $2, approved_at = now() where id = $1 and approved_by is null`, [id, me]);
  await audit({ actorId: admin.id, orgId: null, action: "platform.admin_action.approve", targetType: "rcs_admin_action", targetId: id });
}

export async function execute(admin: SessionUser, id: string) {
  const a = await row(id);
  if (!a.approved_by || !a.approved_at) throw new ApiError(409, "not_approved");
  if (a.executed_at) throw new ApiError(409, "already_executed");
  if (Date.now() - a.approved_at.getTime() > 7 * 86_400_000) throw new ApiError(409, "approval_expired");
  return tx(async (c) => {
    await c.query(`select set_config('rcs.admin_action', $1, true)`, [id]);
    const t = await c.query<{ id: string; role: string }>(`select id, role from users where lower(email) = $1 for update`, [a.target_email]);
    if (!t.rows[0]) throw new ApiError(404, "account_not_found");
    const role = t.rows[0].role;
    if (a.action === "grant_platform_admin") {
      if (role !== "researcher") throw new ApiError(409, "role_not_eligible"); // org and member accounts are never turned into operators
      await c.query(`update users set role = 'platform_admin' where id = $1`, [t.rows[0].id]);
    } else if (a.action === "revoke_platform_admin") {
      if (role !== "platform_admin") throw new ApiError(409, "not_platform_admin");
      await c.query(`update users set role = 'researcher' where id = $1`, [t.rows[0].id]);
    } else {
      await c.query(`update users set disabled = $2 where id = $1`, [t.rows[0].id, a.action === "disable_account"]);
    }
    await c.query(`update rcs_admin_actions set executed_at = now() where id = $1`, [id]);
    await audit({ actorId: admin.id, orgId: null, action: "platform.admin_action.execute", targetType: "rcs_admin_action", targetId: id, detail: { action: a.action } }, c);
    return { executed: true };
  });
}
