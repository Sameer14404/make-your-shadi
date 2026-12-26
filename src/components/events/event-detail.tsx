"use client";

import Link from "next/link";
import { useState } from "react";

import { EVENTS_HREF } from "@/components/auth/auth-routes";
import { FailureBanner } from "@/components/auth/failure-banner";
import { Icon, type IconName } from "@/components/icons";
import { cn } from "@/lib/cn";
import { timeZoneLabel } from "@/lib/dates";
import type { EventView } from "@/modules/events/schemas";

import { dayHeading, eventDate, mapsLink, tintOf, timeRange, typeLabel } from "./event-format";
import { EventPanel } from "./event-panel";
import { ArchiveDialog } from "./events-view";
import { useEventActions } from "./use-event-actions";

/** One event's page (Stitch "Events — Event Detail"). */
export function EventDetail({
  initialEvent,
  timeZone,
  weddingDate,
  tasksCard,
  guestsCard,
}: {
  initialEvent: EventView;
  timeZone: string;
  weddingDate: string;
  /** "Tasks for this event", rendered by the page. */
  tasksCard?: React.ReactNode;
  /** "Guests invited" (step 6). */
  guestsCard?: React.ReactNode;
}) {
  const [event, setEvent] = useState(initialEvent);
  const actions = useEventActions({
    timeZone,
    onSaved: (saved) => setEvent(saved),
    onArchived: (archived) => setEvent(archived),
  });

  const archived = event.archivedAt !== null;
  const label = typeLabel(event.type);
  const date = eventDate(event, timeZone);
  const maps = mapsLink(event);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <Link
        href={EVENTS_HREF}
        className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        <Icon name="arrowLeft" size={18} />
        Back to events
      </Link>

      <div aria-live="polite" className="empty:hidden">
        {actions.notice ? (
          <p className="flex items-center gap-2 rounded-lg bg-done-bg px-4 py-3 text-sm text-done-fg">
            <Icon name="check" size={18} />
            {actions.notice.text}
          </p>
        ) : null}
      </div>
      {actions.failure ? (
        <FailureBanner
          failure={actions.failure}
          onDismiss={actions.dismissFailure}
          onRetry={actions.retry}
        />
      ) : null}

      <header
        className={cn(
          "flex flex-col gap-4 rounded-xl border p-6 sm:flex-row sm:items-start sm:justify-between",
          archived ? "border-border bg-surface" : tintOf(event.type),
        )}
      >
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {label ? (
              <span className="rounded-full border border-fg/10 bg-surface/80 px-2 py-0.5 text-xs font-medium text-fg-secondary">
                {label}
              </span>
            ) : null}
            {date === weddingDate ? (
              <span className="rounded-full bg-primary-tint px-2 py-0.5 text-xs font-medium text-primary">
                Wedding day
              </span>
            ) : null}
            {archived ? (
              <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-fg-secondary">
                Archived · Read-only
              </span>
            ) : null}
          </div>
          <h1 className="font-heading text-[32px] leading-10 font-semibold break-words">
            {event.name}
          </h1>
          <p className="text-sm text-fg-secondary">
            {dayHeading(date)} · {timeRange(event, timeZone)}
          </p>
        </div>
        {archived ? null : (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => actions.askArchive(event)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface px-4 text-sm font-medium hover:bg-subtle"
            >
              <Icon name="archive" size={18} />
              Archive
            </button>
            <button
              type="button"
              onClick={() => actions.openEdit(event)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
            >
              <Icon name="edit" size={18} />
              Edit event
            </button>
          </div>
        )}
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <InfoCard icon="schedule" title="Date & time">
          <p>{dayHeading(date)}</p>
          <p>{timeRange(event, timeZone)}</p>
          <p className="text-xs text-fg-secondary">{timeZoneLabel(timeZone)}</p>
        </InfoCard>
        <InfoCard icon="pin" title="Venue & address">
          {event.venueName || event.address ? (
            <>
              {event.venueName ? <p className="font-medium">{event.venueName}</p> : null}
              {event.address ? <p>{event.address}</p> : null}
              {maps ? (
                <a
                  href={maps}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  Open in Google Maps
                  <Icon name="external" size={16} />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ) : null}
            </>
          ) : (
            <Missing>No venue yet</Missing>
          )}
        </InfoCard>
        <InfoCard icon="dress" title="Dress code">
          {event.dressCode ? <p>{event.dressCode}</p> : <Missing>Not set</Missing>}
        </InfoCard>
        <InfoCard icon="florist" title="Theme & decor">
          {event.theme ? <p>{event.theme}</p> : <Missing>Not set</Missing>}
        </InfoCard>
      </div>

      <InfoCard icon="editNote" title="About this event">
        {event.description ? (
          <p className="whitespace-pre-line">{event.description}</p>
        ) : (
          <Missing>No description yet</Missing>
        )}
      </InfoCard>

      <div className="grid items-start gap-4 md:grid-cols-2">
        {tasksCard ?? <SoonCard icon="check" title="Tasks for this event" />}
        {guestsCard ?? <SoonCard icon="users" title="Guests invited" />}
      </div>

      {actions.panel ? (
        <EventPanel
          mode="edit"
          initial={actions.panel.initial}
          eventId={event.id}
          eventName={event.name}
          original={event}
          timeZone={timeZone}
          weddingDate={weddingDate}
          onClose={actions.closePanel}
          onDone={actions.panelDone}
        />
      ) : null}
      {actions.archiving ? (
        <ArchiveDialog
          name={actions.archiving.name}
          onCancel={actions.cancelArchive}
          onConfirm={() => void actions.archive(actions.archiving!)}
        />
      ) : null}
    </div>
  );
}

function InfoCard({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-5">
      <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-fg-secondary uppercase">
        <Icon name={icon} size={18} className="text-primary" />
        {title}
      </h2>
      <div className="flex flex-col gap-1 text-sm text-fg">{children}</div>
    </section>
  );
}

function Missing({ children }: { children: string }) {
  return <p className="text-fg-secondary italic">{children}</p>;
}

function SoonCard({ icon, title }: { icon: IconName; title: string }) {
  return (
    <section className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-surface/60 p-5">
      <h2 className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
        <Icon name={icon} size={18} />
        {title}
      </h2>
      <span className="rounded-full bg-subtle px-2 py-0.5 text-xs text-fg-secondary">
        Coming soon
      </span>
    </section>
  );
}

export function EventDetailSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-4xl animate-pulse flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10"
      aria-busy="true"
    >
      <span className="sr-only">Loading event…</span>
      <div className="h-6 w-32 rounded bg-subtle" />
      <div className="h-36 rounded-xl bg-subtle" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-28 rounded-xl bg-subtle" />
        <div className="h-28 rounded-xl bg-subtle" />
      </div>
    </div>
  );
}
