import "server-only";
import type { z } from "zod";
import { q } from "@/lib/db";
import { audit } from "@/lib/audit";
import { ApiError } from "@/lib/http";
import type { DependencySchema } from "./validation";

type In<T extends z.ZodType> = z.infer<T>;

/**
 * Dependencies of research production, recorded apart from the Researcher Discard Threshold.
 *
 * The Capital Discard Threshold (CDT) paper was not available for this build, so no CDT definition,
 * threshold or computation is implemented. What is implemented is the separation the Phase 2.1
 * directive requires: resources, compute, equipment, facilities, data, energy, institutions and the
 * owners who decide over them are distinct dependencies, and for each one two things are recorded
 * independently:
 *   material_need     whether the material resource is still needed for the research;
 *   owner_dependence  whether access depends on an owner's decision.
 * Less dependence on an owner (shared governance, self-governed) never implies that the material need
 * has gone; "not needed" must be recorded on its own, with its own evidence.
 *
 * RDT (technical substitutability, economic discard rationality, institutional exclusion) concerns the
 * researcher. These records concern the means of research. Neither is inferred from the other.
 */

export const CDT_STATUS = {
  paperAvailable: false,
  implemented: "Separate dependency records only. No CDT threshold, score or prediction.",
};

export type DependencyRow = { id: string; resource_kind: string; material_need: string; owner_dependence: string; [k: string]: unknown };

/** Pure: counts per axis, never combined. "Owner dependence reduced while the material need remains" is reported as its own case. */
export function dependencySummary(rows: DependencyRow[]) {
  const count = (k: "material_need" | "owner_dependence") => rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r[k]]: (m[r[k]] ?? 0) + 1 }), {});
  return {
    materialNeed: count("material_need"),
    ownerDependence: count("owner_dependence"),
    lessOwnerDependenceButStillNeeded: rows.filter((r) => ["shared_governance", "self_governed"].includes(r.owner_dependence) && ["needed", "reduced"].includes(r.material_need)).length,
  };
}

export async function addDependency(meId: string, userId: string, d: In<typeof DependencySchema>) {
  if (d.workId && !(await q(`select 1 from rcs_works where id = $1 and (owner_id = $2 or exists (select 1 from rcs_contributions c where c.work_id = rcs_works.id and c.contributor_profile_id = $2))`, [d.workId, meId])).length) throw new ApiError(404, "work_not_found");
  const r = await q<{ id: string }>(
    `insert into rcs_dependencies (subject_id, work_id, resource_kind, provider, description, material_need, owner_dependence, substitutes, evidence_level, visibility, observed_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
    [meId, d.workId, d.resourceKind, d.provider, d.description, d.materialNeed, d.ownerDependence, d.substitutes, d.evidenceLevel, d.visibility, d.observedAt]);
  await audit({ actorId: userId, orgId: null, action: "rcs.dependency.create", targetType: "rcs_dependency", targetId: r[0].id });
  return r[0];
}

/** Own records, and others' records they chose to show to members. */
export async function listDependencies(meId: string) {
  const rows = await q<DependencyRow>(
    `select d.*, p.handle subject_handle, w.title work_title from rcs_dependencies d join rcs_profiles p on p.id = d.subject_id left join rcs_works w on w.id = d.work_id
      where d.subject_id = $1 or d.visibility = 'members' order by d.created_at desc limit 200`, [meId]);
  return { status: CDT_STATUS, rows, summary: dependencySummary(rows.filter((r) => r.subject_id === meId)) };
}
