import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { EventsSkeleton, EventsView } from "@/components/events/events-view";
import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { listEvents } from "@/modules/events/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Events",
  robots: { index: false, follow: false },
};

/** Wedding events (PRD 9.5). No session → sign in; no wedding → onboarding. */
export default function EventsPage() {
  return (
    <Suspense
      fallback={
        <div data-theme="light" className="min-h-dvh bg-background">
          <IconFont />
          <EventsSkeleton />
        </div>
      }
    >
      <Events />
    </Suspense>
  );
}

async function Events() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  // Archived ones too, so "Show archived" needs no second request.
  const events = await listEvents(user, { includeArchived: true });
  return (
    <WeddingShell user={user} current={current}>
      <EventsView
        initialEvents={events}
        timeZone={current.wedding.timeZone}
        weddingDate={current.wedding.weddingDate}
      />
    </WeddingShell>
  );
}
