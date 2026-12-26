import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { VendorsSkeleton, VendorsView } from "@/components/vendors/vendors-view";
import { getVendorBoard } from "@/modules/vendors/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Vendors",
  robots: { index: false, follow: false },
};

/** Vendors and vendor discovery (PRD 9.16–9.17). No booking or payments. */
export default function VendorsPage() {
  return (
    <Suspense fallback={<VendorsSkeleton />}>
      <Vendors />
    </Suspense>
  );
}

async function Vendors() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  await connection();
  const board = await getVendorBoard(user);
  return (
    <>
      <VendorsView
        initialVendors={board.vendors}
        initialTotals={board.totals}
        events={board.events}
        near={board.discovery.near}
        categories={board.discovery.categories}
      />
    </>
  );
}
