import type { Metadata } from "next";
import { Types } from "mongoose";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { EventDetail, EventDetailSkeleton } from "@/components/events/event-detail";
import { EventGuestsCard } from "@/components/guests/event-guests-card";
import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { EventTasksCard } from "@/components/tasks/event-tasks-card";
import { todayInTimeZone } from "@/lib/dates";
import { getEvent } from "@/modules/events/service";
import { listEventTasks } from "@/modules/tasks/service";
import { getRsvpSummary } from "@/modules/guests/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";
import { isObjectId } from "@/server/db/object-id";
import { AppError } from "@/server/http/app-error";

export const metadata: Metadata = {
  title: "Event",
  robots: { index: false, follow: false },
};

type Params = Promise<{ eventId: string }>;

/** One event (Stitch "Events — Event Detail"). Another wedding's event is a 404. */
export default function EventPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <div data-theme="light" className="min-h-dvh bg-background">
          <IconFont />
          <EventDetailSkeleton />
        </div>
      }
    >
      <EventLoader params={params} />
    </Suspense>
  );
}

async function EventLoader({ params }: { params: Params }) {
  const { eventId } = await params;
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);
  if (!isObjectId(eventId)) notFound();

  const event = await getEvent(user, new Types.ObjectId(eventId)).catch((error: unknown) => {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  });
  if (!event) notFound();

  // Due dates ("Overdue", "Tomorrow") depend on today's date.
  await connection();
  const [tasks, guests] = await Promise.all([
    listEventTasks(user, new Types.ObjectId(eventId)),
    getRsvpSummary(user, new Types.ObjectId(eventId)),
  ]);
  const { timeZone } = current.wedding;
  return (
    <WeddingShell user={user} current={current}>
      <EventDetail
        initialEvent={event}
        timeZone={current.wedding.timeZone}
        weddingDate={current.wedding.weddingDate}
        guestsCard={<EventGuestsCard summary={guests} />}
        tasksCard={
          <EventTasksCard
            eventId={event.id}
            initialTasks={tasks}
            archived={event.archivedAt !== null}
            timeZone={timeZone}
            today={todayInTimeZone(timeZone)}
          />
        }
      />
    </WeddingShell>
  );
}
