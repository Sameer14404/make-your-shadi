import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { DashboardSkeleton, WeddingDashboard } from "@/components/dashboard/dashboard-view";
import { getDashboard } from "@/modules/dashboard/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

/** The wedding dashboard (PRD 9.3). No session → sign in; no wedding → onboarding. */
export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const { user, hadCookie } = await readServerSession();
  // A cookie that no longer matches a session means it expired or was revoked.
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  // The countdown depends on today's date: render per request.
  await connection();
  const data = await getDashboard(user);
  return (
    <>
      <WeddingDashboard data={data} />
    </>
  );
}
