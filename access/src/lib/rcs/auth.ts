import "server-only";
import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { q1 } from "@/lib/db";
import { ApiError, requireUser } from "@/lib/http";
import { currentUser, type SessionUser } from "@/lib/auth/session";
import type { Lang } from "@/lib/i18n";
import { assertParticipant } from "./security";

export type Profile = { id: string; handle: string; display_name: string; affiliation: string | null; orcid: string | null; bio: string | null; data_kind: string; created_at: string };

export async function profileForUser(userId: string): Promise<Profile | null> {
  return q1<Profile>(`select id, handle, display_name, affiliation, orcid, bio, data_kind, created_at from rcs_profiles where user_id = $1 and deleted_at is null`, [userId]);
}

/**
 * An RCS member with a live profile. Other roles (including the platform operator) get 403. Requests
 * that change shared records also pass the closed-beta gates (verified email, current consent);
 * routes that must always work — consent, email verification, sessions, export and deletion — pass
 * { gate: false }.
 */
export async function requireMember(req: NextRequest, opts: { gate?: boolean } = {}): Promise<{ user: SessionUser; me: Profile }> {
  const user = await requireUser(req);
  if (user.role !== "rcs_member") throw new ApiError(403, "rcs_members_only");
  const me = await profileForUser(user.id);
  if (!me) throw new ApiError(403, "no_profile");
  if (req.method !== "GET" && opts.gate !== false) await assertParticipant(me.id, user.id);
  return { user, me };
}

/** For pages. Call inside <Suspense> (reads cookies). Returns null for visitors who are not members. */
export async function memberOrNull(): Promise<{ user: SessionUser; me: Profile } | null> {
  const user = await currentUser();
  if (!user || user.role !== "rcs_member") return null;
  const me = await profileForUser(user.id);
  return me ? { user, me } : null;
}

export async function memberPage(lang: Lang): Promise<{ user: SessionUser; me: Profile }> {
  const m = await memberOrNull();
  if (!m) redirect(`/${lang}/rcs/join`);
  return m;
}

/** SQL predicate: may profile $n see work alias `w`? */
export const canSeeWork = (w: string, n: number) =>
  `(${w}.visibility in ('members','public') or ${w}.owner_id = $${n} or exists (select 1 from rcs_contributions vc where vc.work_id = ${w}.id and vc.contributor_profile_id = $${n} and vc.status <> 'withdrawn'))`;

/** SQL predicate for evidence alias `e` on visible work alias `w`. */
export const canSeeEvidence = (e: string, w: string, n: number) =>
  `(${e}.owner_id = $${n} or ${w}.owner_id = $${n} or (${e}.visibility in ('members','public') and ${canSeeWork(w, n)}))`;
