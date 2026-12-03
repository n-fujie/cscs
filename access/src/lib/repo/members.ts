import "server-only";
import { q, q1 } from "@/lib/db";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { ApiError } from "@/lib/http";

export type MemberRow = { id: string; email: string; display_name: string; role: string; disabled: boolean; created_at: string };

export async function listMembers(orgId: string): Promise<MemberRow[]> {
  return q<MemberRow>(`select id, email, display_name, role, disabled, created_at from users where org_id = $1 order by created_at`, [orgId]);
}

export async function addMember(orgId: string, actorId: string, m: { email: string; displayName: string; role: string; password: string }) {
  const exists = await q1(`select 1 from users where lower(email) = lower($1)`, [m.email]);
  if (exists) throw new ApiError(409, "email_taken");
  const row = await q1<{ id: string }>(
    `insert into users (email, password_hash, display_name, role, org_id) values ($1,$2,$3,$4,$5) returning id`,
    [m.email, await hashPassword(m.password), m.displayName, m.role, orgId],
  );
  await audit({ actorId, orgId, action: "member.add", targetType: "user", targetId: row!.id, detail: { role: m.role } });
  return row!;
}

export type AuditRow = { id: number; at: string; action: string; target_type: string | null; target_id: string | null; detail: unknown; actor: string | null };

export async function listAudit(orgId: string, limit = 200): Promise<AuditRow[]> {
  return q<AuditRow>(
    `select l.id, l.at, l.action, l.target_type, l.target_id, l.detail, u.display_name actor
       from audit_logs l left join users u on u.id = l.actor_user_id where l.org_id = $1 order by l.at desc limit $2`,
    [orgId, limit],
  );
}
