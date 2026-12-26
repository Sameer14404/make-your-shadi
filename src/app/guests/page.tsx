import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { GuestsSkeleton, GuestsView } from "@/components/guests/guests-view";
import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { GUEST_PAGE_DEFAULT } from "@/modules/guests/schemas";
import { getRsvpSummary, listGuestEventOptions, listGuests } from "@/modules/guests/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Guests & RSVP",
  robots: { index: false, follow: false },
};

/** Guests & RSVP (PRD 9.7–9.9): the first page is rendered on the server. */
export default function GuestsPage() {
  return (
    <Suspense
      fallback={
        <div data-theme="light" className="min-h-dvh bg-background">
          <IconFont />
          <GuestsSkeleton />
        </div>
      }
    >
      <Guests />
    </Suspense>
  );
}

async function Guests() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  const [page, summary, events] = await Promise.all([
    listGuests(user, { page: 1, limit: GUEST_PAGE_DEFAULT }),
    getRsvpSummary(user),
    listGuestEventOptions(user),
  ]);
  const { wedding } = current;
  return (
    <WeddingShell user={user} current={current}>
      <GuestsView
        initialPage={page}
        initialSummary={summary}
        events={events}
        timeZone={wedding.timeZone}
        wedding={{
          groomName: wedding.groomName,
          brideName: wedding.brideName,
          weddingDate: wedding.weddingDate,
          city: wedding.location?.city ?? wedding.location?.formattedAddress ?? null,
        }}
      />
    </WeddingShell>
  );
}
