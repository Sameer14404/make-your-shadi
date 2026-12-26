"use client";

import { useMemo, useState } from "react";

import { FailureBanner } from "@/components/auth/failure-banner";
import { Icon } from "@/components/icons";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { cn } from "@/lib/cn";
import { timeZoneLabel } from "@/lib/dates";
import { EVENT_TYPES, EVENT_TYPE_LABELS, type EventView } from "@/modules/events/schemas";

import { EventCard } from "./event-card";
import { dayHeading, groupByDay, matchesSearch } from "./event-format";
import { EventPanel } from "./event-panel";
import { useEventActions } from "./use-event-actions";

/** Presets offered when there are no events yet (Stitch "Events — Empty"). */
const STARTERS = EVENT_TYPES.filter((type) => type !== "CUSTOM");

/**
 * The Events page (PRD 9.5; Stitch "Events — Default / Show archived /
 * Empty"): events grouped by day in the wedding's time zone.
 */
export function EventsView({
  initialEvents,
  timeZone,
  weddingDate,
}: {
  /** Active and archived events, ordered by start. */
  initialEvents: EventView[];
  timeZone: string;
  weddingDate: string;
}) {
  const [events, setEvents] = useState(initialEvents);
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState<string | null>(null);

  const actions = useEventActions({
    timeZone,
    onSaved: (event, created) => {
      setEvents((list) =>
        created ? [...list, event] : list.map((item) => (item.id === event.id ? event : item)),
      );
      setHighlight(event.id);
    },
    onArchived: (event) => {
      setEvents((list) => list.map((item) => (item.id === event.id ? event : item)));
      setHighlight(null);
    },
    onGone: (eventId) => setEvents((list) => list.filter((item) => item.id !== eventId)),
  });

  const active = events.filter((event) => event.archivedAt === null);
  const archivedCount = events.length - active.length;
  const visible = useMemo(
    () =>
      (showArchived ? events : events.filter((event) => event.archivedAt === null)).filter(
        (event) => matchesSearch(event, query),
      ),
    [events, showArchived, query],
  );
  const groups = groupByDay(visible, timeZone);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-[32px] leading-10 font-semibold">Events</h1>
            <p className="max-w-xl text-sm text-fg-secondary">
              Your wedding timeline across ceremonies and celebrations. Times shown in{" "}
              {timeZoneLabel(timeZone)}.
            </p>
          </div>
          {active.length > 0 || archivedCount > 0 ? (
            <button
              type="button"
              onClick={() => actions.openAdd()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
            >
              <Icon name="plus" size={20} />
              Add event
            </button>
          ) : null}
        </div>

        {events.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full min-w-0 sm:w-auto sm:flex-1 sm:max-w-sm">
              <Icon
                name="search"
                size={20}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-secondary"
              />
              <input
                type="search"
                aria-label="Search events"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search events, venues, dress codes…"
                className="min-h-11 w-full rounded-lg border border-control-border bg-surface pr-3 pl-10 text-base placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
              />
            </div>
            {archivedCount > 0 ? (
              <label className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-fg-secondary">
                Show archived ({archivedCount})
                <span className="relative inline-flex">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="h-6 w-10 rounded-full bg-control-border transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-1 left-1 size-4 rounded-full bg-surface transition-transform peer-checked:translate-x-4"
                  />
                </span>
              </label>
            ) : null}
          </div>
        ) : null}
      </header>

      <div aria-live="polite" className="empty:hidden">
        {actions.notice ? (
          <p
            className={cn(
              "flex items-center gap-2 rounded-lg px-4 py-3 text-sm",
              actions.notice.tone === "success" ? "bg-done-bg text-done-fg" : "bg-subtle text-fg",
            )}
          >
            <Icon name={actions.notice.tone === "success" ? "check" : "info"} size={18} />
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

      {events.length === 0 ? (
        <EmptyState
          onPick={(type) => actions.openAdd(type)}
          onCustom={() => actions.openAdd("CUSTOM")}
        />
      ) : groups.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-fg-secondary">
          {query.trim()
            ? `No events match “${query.trim()}”.`
            : "All your events are archived. Add a new one, or turn on Show archived."}
        </p>
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map((group) => (
            <section
              key={group.date}
              aria-labelledby={`day-${group.date}`}
              className="flex flex-col gap-3"
            >
              <h2
                id={`day-${group.date}`}
                className="flex flex-wrap items-center gap-2 border-b border-border pb-2"
              >
                <span className="font-heading text-xl font-semibold">{dayHeading(group.date)}</span>
                {group.date === weddingDate ? (
                  <span className="rounded-full bg-primary-tint px-2 py-0.5 text-xs font-medium text-primary">
                    Wedding day
                  </span>
                ) : null}
                <span className="text-xs text-fg-secondary">
                  · {group.events.length} {group.events.length === 1 ? "event" : "events"}
                </span>
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {group.events.map((event) => (
                  <EventCard
                    key={event.id}
                    event={event}
                    timeZone={timeZone}
                    highlighted={highlight === event.id}
                    onEdit={actions.openEdit}
                    onArchive={actions.askArchive}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {actions.panel ? (
        <EventPanel
          key={actions.panel.mode === "edit" ? actions.panel.event.id : "add"}
          mode={actions.panel.mode}
          initial={actions.panel.initial}
          eventId={actions.panel.mode === "edit" ? actions.panel.event.id : undefined}
          eventName={actions.panel.mode === "edit" ? actions.panel.event.name : undefined}
          original={actions.panel.mode === "edit" ? actions.panel.event : undefined}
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
      {actions.busy ? (
        <span className="sr-only" role="status">
          Archiving…
        </span>
      ) : null}
    </div>
  );
}

export function ArchiveDialog({
  name,
  onCancel,
  onConfirm,
}: {
  name: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      title={`Archive ${name}?`}
      body="This event will leave your active plan, but tasks, guests and expenses linked to it will keep their history. You can still view archived events."
      cancelLabel="Cancel"
      confirmLabel="Archive event"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

function EmptyState({
  onPick,
  onCustom,
}: {
  onPick: (type: (typeof STARTERS)[number]) => void;
  onCustom: () => void;
}) {
  return (
    <section className="flex flex-col items-center gap-5 rounded-xl border border-border bg-surface px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
        <Icon name="calendar" size={28} />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-2xl font-semibold">No events planned yet</h2>
        <p className="max-w-md text-sm text-fg-secondary">
          Add your ceremonies and celebrations to build the wedding timeline. Start with a common
          one:
        </p>
      </div>
      <div className="flex max-w-lg flex-wrap justify-center gap-2">
        {STARTERS.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => onPick(type)}
            className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-background px-4 text-sm hover:border-primary hover:text-primary"
          >
            <Icon name="plus" size={18} />
            {EVENT_TYPE_LABELS[type]}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onCustom}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-hover"
      >
        <Icon name="plus" size={20} />
        Add custom event
      </button>
    </section>
  );
}

export function EventsSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-5xl animate-pulse flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10"
      aria-busy="true"
    >
      <span className="sr-only">Loading events…</span>
      <div className="h-10 w-40 rounded-lg bg-subtle" />
      <div className="h-4 w-80 max-w-full rounded bg-subtle" />
      {[0, 1].map((group) => (
        <div key={group} className="flex flex-col gap-3">
          <div className="h-6 w-56 rounded bg-subtle" />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-40 rounded-xl bg-subtle" />
            <div className="h-40 rounded-xl bg-subtle" />
          </div>
        </div>
      ))}
    </div>
  );
}
