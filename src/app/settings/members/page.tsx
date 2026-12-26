import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { MembersPanel } from "@/components/members/members-panel";
import { MembersSkeleton } from "@/components/members/members-skeleton";
import { listInvitations, listMembers } from "@/modules/member-invitations/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";
import { WeddingShell } from "@/components/layout/wedding-shell";

export const metadata: Metadata = {
  title: "Wedding members",
  robots: { index: false, follow: false },
};

/** Settings → Wedding members (PRD 9.4). Admins manage; Managers see the list. */
export default function MembersPage() {
  return (
    <Suspense fallback={<MembersSkeleton />}>
      <Members />
    </Suspense>
  );
}

async function Members() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  const now = new Date();
  const { role, members } = await listMembers(user);
  const invitations = role === "ADMIN" ? await listInvitations(user, now) : [];
  return (
    <WeddingShell user={user} current={current}>
      <MembersPanel
        role={role}
        currentUserId={user.id}
        members={members}
        invitations={invitations}
        timeZone={current.wedding.timeZone}
        now={now.toISOString()}
      />
    </WeddingShell>
  );
}
