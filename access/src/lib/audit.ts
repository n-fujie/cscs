import "server-only";
import type { PoolClient } from "pg";
import { q } from "@/lib/db";

export async function audit(
  entry: { actorId: string | null; orgId: string | null; action: string; targetType?: string; targetId?: string; detail?: Record<string, unknown> },
  client?: PoolClient,
): Promise<void> {
  const sql = `insert into audit_logs (actor_user_id, org_id, action, target_type, target_id, detail) values ($1,$2,$3,$4,$5,$6)`;
  const params = [entry.actorId, entry.orgId, entry.action, entry.targetType ?? null, entry.targetId ?? null, JSON.stringify(entry.detail ?? {})];
  if (client) await client.query(sql, params);
  else await q(sql, params);
}
