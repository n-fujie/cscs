import "server-only";
import { redirect } from "next/navigation";
import { currentUser, type SessionUser } from "@/lib/auth/session";
import { can, isOrgRole, type Action } from "@/lib/auth/permissions";
import type { Lang } from "@/lib/i18n";

/** For institutional pages. Must be called inside a <Suspense> boundary (it reads cookies). */
export async function orgUser(lang: Lang, action: Action): Promise<{ user: SessionUser & { orgId: string }; allowed: boolean }> {
  const user = await currentUser();
  if (!user) redirect(`/${lang}/login`);
  if (user.role === "rcs_member") redirect(`/${lang}/rcs`);
  if (!isOrgRole(user.role) || !user.orgId) redirect(`/${lang}/research`);
  return { user: user as SessionUser & { orgId: string }, allowed: can(user.role, action) };
}
