import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { WeddingDetailsForm } from "@/components/settings/wedding-details-form";
import { WeddingDetailsSkeleton } from "@/components/settings/wedding-details-skeleton";
import { getPublicEnv } from "@/config/public-env";
import { todayInTimeZone } from "@/lib/dates";
import { getCurrentWedding, toWeddingDetails } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";
import { WeddingShell } from "@/components/layout/wedding-shell";

export const metadata: Metadata = {
  title: "Wedding details",
  robots: { index: false, follow: false },
};

/** Settings → Wedding details (PRD 9.25). Admins and Managers can edit. */
export default function WeddingDetailsPage() {
  return (
    <Suspense fallback={<WeddingDetailsSkeleton />}>
      <WeddingDetails />
    </Suspense>
  );
}

async function WeddingDetails() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  const wedding = toWeddingDetails(current.wedding);
  // The public website lives at /w/<slug> (SYSTEM_DESIGN §7.2).
  const host = new URL(getPublicEnv().NEXT_PUBLIC_APP_URL).host;
  return (
    <WeddingShell user={user} current={current}>
      <WeddingDetailsForm
        wedding={wedding}
        websiteAddress={`${host}/w/${wedding.website.slug}`}
        today={todayInTimeZone(wedding.timeZone)}
      />
    </WeddingShell>
  );
}
