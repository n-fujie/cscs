import "server-only";
import { q1 } from "@/lib/db";

export type OrgStats = {
  total: number;
  synthetic: number;
  open: number;
  housed: number;
  appealed: number;
  corrected: number;
  correctedNotHoused: number;
  reasonUnknown: number;
  restored: number;
  retained30Yes: number;
  retained90Yes: number;
  dueSoon: number;
  missedDeadlines: number;
  pendingHolds: number;
  costYen: number;
  lossYen: number;
};

/** Aggregates only — no row-level data leaves this function. */
export async function orgStats(orgId: string): Promise<OrgStats> {
  const r = await q1<Record<string, string>>(
    `select
       count(*) total,
       count(*) filter (where data_kind = 'synthetic') synthetic,
       count(*) filter (where status = 'open') open,
       count(*) filter (where status = 'housed') housed,
       count(*) filter (where appeal_type is not null) appealed,
       count(*) filter (where correction_status = 'corrected') corrected,
       count(*) filter (where correction_status = 'corrected' and moved_in_on is null) corrected_not_housed,
       count(*) filter (where reason_status <> 'stated') reason_unknown,
       count(*) filter (where material_access_restored_at is not null) restored,
       count(*) filter (where retained_30 = 'yes') retained30_yes,
       count(*) filter (where retained_90 = 'yes') retained90_yes,
       (select count(*) from case_deadlines d where d.org_id = $1 and d.outcome = 'pending' and d.due_on <= current_date + 7) due_soon,
       (select count(*) from case_deadlines d where d.org_id = $1 and d.outcome = 'missed') missed_deadlines,
       (select count(*) from property_holds h where h.org_id = $1 and h.status = 'requested') pending_holds,
       (select coalesce(sum(amount_yen),0) from cost_records k where k.org_id = $1 and k.kind <> 'loss') cost_yen,
       (select coalesce(sum(amount_yen),0) from cost_records k where k.org_id = $1 and k.kind = 'loss') loss_yen
     from cases where org_id = $1`,
    [orgId],
  );
  const n = (k: string) => Number(r?.[k] ?? 0);
  return {
    total: n("total"),
    synthetic: n("synthetic"),
    open: n("open"),
    housed: n("housed"),
    appealed: n("appealed"),
    corrected: n("corrected"),
    correctedNotHoused: n("corrected_not_housed"),
    reasonUnknown: n("reason_unknown"),
    restored: n("restored"),
    retained30Yes: n("retained30_yes"),
    retained90Yes: n("retained90_yes"),
    dueSoon: n("due_soon"),
    missedDeadlines: n("missed_deadlines"),
    pendingHolds: n("pending_holds"),
    costYen: n("cost_yen"),
    lossYen: n("loss_yen"),
  };
}
