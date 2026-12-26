"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";
import type { EventView } from "@/modules/events/schemas";

import { tintOf, timeRange, typeLabel, venueLine } from "./event-format";

export const eventHref = (id: string) => `/events/${id}`;

/** One ceremony card (Stitch "Events — Default"). Archived ones are faded and read-only. */
export function EventCard({
  event,
  timeZone,
  highlighted,
  onEdit,
  onArchive,
}: {
  event: EventView;
  timeZone: string;
  highlighted?: boolean;
  onEdit: (event: EventView) => void;
  onArchive: (event: EventView) => void;
}) {
  const archived = event.archivedAt !== null;
  const label = typeLabel(event.type);
  const venue = venueLine(event);

  return (
    <article
      aria-label={event.name}
      className={cn(
        "relative flex flex-col gap-2 rounded-xl border p-5 transition-shadow",
        archived ? "border-border bg-surface opacity-70" : tintOf(event.type),
        highlighted ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : null,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {label ? (
            <span className="rounded-full border border-fg/10 bg-surface/80 px-2 py-0.5 text-[11px] leading-4 font-medium text-fg-secondary">
              {label}
            </span>
          ) : null}
          {archived ? (
            <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] leading-4 font-medium text-fg-secondary">
              Archived · Read-only
            </span>
          ) : null}
        </div>
        {archived ? null : (
          <CardMenu
            name={event.name}
            onEdit={() => onEdit(event)}
            onArchive={() => onArchive(event)}
          />
        )}
      </div>
      <h3 className="font-heading text-xl leading-7 font-semibold">
        <Link href={eventHref(event.id)} className="hover:underline focus-visible:underline">
          {event.name}
        </Link>
      </h3>
      <ul className="flex flex-col gap-1.5 text-sm text-fg-secondary">
        <Detail icon="schedule">{`${timeRange(event, timeZone)}`}</Detail>
        {venue ? <Detail icon="pin">{venue}</Detail> : null}
        {event.dressCode ? <Detail icon="dress">{`Dress code: ${event.dressCode}`}</Detail> : null}
        {event.theme ? <Detail icon="florist">{`Theme: ${event.theme}`}</Detail> : null}
      </ul>
    </article>
  );
}

function Detail({
  icon,
  children,
}: {
  icon: "schedule" | "pin" | "dress" | "florist";
  children: string;
}) {
  return (
    <li className="flex items-start gap-2">
      <Icon name={icon} size={18} className="mt-px shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

function CardMenu({
  name,
  onEdit,
  onArchive,
}: {
  name: string;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-subtle";
  return (
    <div ref={ref} className="relative -mt-1 -mr-2">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Actions for ${name}`}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-full hover:bg-surface/80"
      >
        <Icon name="more" size={22} />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute top-11 right-0 z-30 flex w-44 flex-col rounded-lg border border-control-border bg-surface p-1 shadow-xl ring-1 ring-fg/5"
        >
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
          >
            <Icon name="edit" size={18} />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              onArchive();
            }}
          >
            <Icon name="archive" size={18} />
            Archive
          </button>
        </div>
      ) : null}
    </div>
  );
}
