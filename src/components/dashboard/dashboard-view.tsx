import Link from "next/link";

import { EVENTS_HREF, WEDDING_DETAILS_HREF } from "@/components/auth/auth-routes";
import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";
import { formatInrFromPaise } from "@/lib/format/inr";
import type { DashboardView } from "@/modules/dashboard/schemas";

import { clockTime, countdownText, longDate, percent, shortDate } from "./format";
import { CardLink, ComingSoonNote, DashCard, StatCard } from "./parts";
import { TasksCard } from "./tasks-card";

/** Soft tints for ceremony cards, in order (Stitch "Home"). */
const EVENT_TINTS = [
  "bg-done-bg/70 border-done-bg",
  "bg-progress-bg/70 border-progress-bg",
  "bg-primary-tint/70 border-primary-tint",
  "bg-pending-bg/70 border-pending-bg",
];

/**
 * The wedding dashboard (PRD 9.3, Stitch "Ashu & Priya — Home", DECISIONS
 * #30). Countdown and identity are real; cards marked Sample preview
 * features that aren't built yet.
 */
export function WeddingDashboard({ data }: { data: DashboardView }) {
  const { countdown, wedding, summary } = data;
  const anySample = Object.values(data.sample).some(Boolean);
  const replied = summary.rsvps.attending + summary.rsvps.notAttending;
  const remaining = summary.tasks.total - summary.tasks.completed;

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-6 px-4 py-6 lg:px-8 lg:py-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-[2rem] leading-10 font-semibold lg:text-[2.5rem] lg:leading-[3rem]">
            Wedding overview
          </h1>
          <p className="text-fg-secondary lg:text-lg">
            <span className="font-medium text-primary">
              {countdownText(countdown.weddingDate, countdown.today)}
            </span>
            {" · "}
            {longDate(countdown.weddingDate)}
            {wedding.place ? ` · ${wedding.place}` : null}
          </p>
        </div>
        <Link
          href={WEDDING_DETAILS_HREF}
          className="inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-lg border border-control-border bg-surface px-4 text-sm font-medium transition-colors hover:bg-subtle"
        >
          <Icon name="editNote" size={18} />
          Edit details
        </Link>
      </header>

      {anySample ? (
        <p className="flex items-start gap-2 rounded-xl border border-border bg-subtle p-4 text-sm text-fg-secondary">
          <Icon name="info" size={20} className="shrink-0 text-primary" />
          <span>
            Some features are still coming. Cards marked{" "}
            <span className="font-medium text-primary">Sample</span> show how your plan will look;
            they aren&apos;t your data.
          </span>
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3 lg:gap-6">
        <StatCard
          label="Total expenses"
          icon="receipt"
          value={formatInrFromPaise(summary.totalExpensePaise)}
          detail={
            data.sample.summary
              ? `Across ${summary.expenseEntries} entries · ${summary.vendors} vendors`
              : `Across ${summary.expenseEntries} ${summary.expenseEntries === 1 ? "entry" : "entries"} · ${summary.vendors} ${summary.vendors === 1 ? "vendor" : "vendors"}`
          }
          sample={data.sample.summary}
        />
        <StatCard
          label="Guests & RSVP"
          icon="users"
          value={`${replied} / ${summary.guests}`}
          progress={percent(replied, summary.guests)}
          detail={`${summary.rsvps.pending} awaiting reply · ${summary.rsvps.attending} attending`}
          sample={data.sample.guestSummary}
        />
        <StatCard
          label="Tasks completed"
          icon="check"
          value={`${summary.tasks.completed} / ${summary.tasks.total}`}
          progress={percent(summary.tasks.completed, summary.tasks.total)}
          detail={`${summary.tasks.dueThisWeek} due this week · ${remaining} remaining`}
          sample={data.sample.taskSummary}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-6">
        <DashCard
          title="Ceremonies & events"
          icon="calendar"
          sample={data.sample.upcomingEvents}
          action={<CardLink href={EVENTS_HREF}>All events</CardLink>}
        >
          {data.upcomingEvents.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-fg-secondary">
              No upcoming events.{" "}
              <Link href={EVENTS_HREF} className="font-medium text-primary hover:underline">
                Plan one
              </Link>
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {data.upcomingEvents.map((event, index) => {
                const body = (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs text-fg-secondary">
                      <span>
                        {shortDate(event.date)} · {clockTime(event.time)}
                      </span>
                      {event.guestCount !== null ? <span>{event.guestCount} guests</span> : null}
                    </div>
                    <p className="font-heading text-lg leading-6 font-semibold">{event.name}</p>
                    <p className="text-sm text-fg-secondary">
                      {event.venue ?? "Venue to be decided"}
                    </p>
                  </>
                );
                const box = cn(
                  "flex h-full flex-col gap-1 rounded-lg border p-4",
                  EVENT_TINTS[index % EVENT_TINTS.length],
                );
                return (
                  <li key={event.id}>
                    {data.sample.upcomingEvents ? (
                      <div className={box}>{body}</div>
                    ) : (
                      <Link
                        href={`${EVENTS_HREF}/${event.id}`}
                        className={cn(box, "transition-shadow hover:shadow-md")}
                      >
                        {body}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {data.sample.upcomingEvents ? (
            <ComingSoonNote>
              {summary.events} ceremonies are shown as an example. Add your first event and
              they&apos;ll appear here.
            </ComingSoonNote>
          ) : null}
        </DashCard>

        <DashCard title="Upcoming payments" icon="store" sample={data.sample.upcomingPayments}>
          <ul className="flex flex-col divide-y divide-border">
            {data.upcomingPayments.map((payment) => (
              <li
                key={payment.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{payment.vendorName}</span>
                  <span className="text-xs text-fg-secondary">
                    Due {shortDate(payment.dueDate)} · {payment.category}
                  </span>
                </div>
                <span className="shrink-0 text-sm font-medium">
                  {formatInrFromPaise(payment.amountPaise)}
                </span>
              </li>
            ))}
          </ul>
          {data.sample.upcomingPayments ? (
            <ComingSoonNote>Vendor payments are coming soon.</ComingSoonNote>
          ) : null}
        </DashCard>
      </div>

      <TasksCard
        tasks={data.upcomingTasks}
        today={countdown.today}
        sample={data.sample.upcomingTasks}
      />
    </div>
  );
}

/** Loading state: the same blocks in soft placeholders. */
export function DashboardSkeleton() {
  const block = "animate-pulse rounded-xl bg-subtle motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading your dashboard"
      className="mx-auto flex w-full max-w-[1040px] flex-col gap-6 px-4 py-6 lg:px-8 lg:py-10"
    >
      <div className="flex flex-col gap-2">
        <div className={cn(block, "h-10 w-72")} />
        <div className={cn(block, "h-5 w-96 max-w-full")} />
      </div>
      <div className="grid gap-4 md:grid-cols-3 lg:gap-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn(block, "h-36")} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[7fr_5fr] lg:gap-6">
        <div className={cn(block, "h-72")} />
        <div className={cn(block, "h-72")} />
      </div>
      <div className={cn(block, "h-80")} />
    </div>
  );
}
