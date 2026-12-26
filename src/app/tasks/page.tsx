import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { TasksSkeleton, TasksView } from "@/components/tasks/tasks-view";
import { todayInTimeZone } from "@/lib/dates";
import { getTaskBoard } from "@/modules/tasks/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";
import { isObjectId } from "@/server/db/object-id";

export const metadata: Metadata = {
  title: "Tasks",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Wedding tasks (PRD 9.6). `?event=<id>` opens "Add task" for that event. */
export default function TasksPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div data-theme="light" className="min-h-dvh bg-background">
          <IconFont />
          <TasksSkeleton />
        </div>
      }
    >
      <Tasks searchParams={searchParams} />
    </Suspense>
  );
}

async function Tasks({ searchParams }: { searchParams: SearchParams }) {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  const { event } = await searchParams;
  // "Overdue" and the quick dates depend on today's date: render per request.
  await connection();
  const board = await getTaskBoard(user);
  const { timeZone, weddingDate } = current.wedding;
  return (
    <WeddingShell user={user} current={current}>
      <TasksView
        initialTasks={board.tasks}
        members={board.members}
        events={board.events}
        myMembershipId={board.myMembershipId}
        myName={user.name}
        timeZone={timeZone}
        today={todayInTimeZone(timeZone)}
        weddingDate={weddingDate}
        startWith={typeof event === "string" && isObjectId(event) ? { eventId: event } : undefined}
      />
    </WeddingShell>
  );
}
