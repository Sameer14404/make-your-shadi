import { utcToZoned } from "@/lib/dates";
import { EVENT_TYPE_LABELS, type EventType, type EventView } from "@/modules/events/schemas";

/** Soft card tint per ceremony (Stitch "Events — Default"). */
export const EVENT_TINTS: Record<EventType | "NONE", string> = {
  ROKA: "bg-primary-tint/70 border-primary-tint",
  ENGAGEMENT: "bg-pending-bg/70 border-pending-bg",
  MEHENDI: "bg-done-bg/80 border-done-bg",
  HALDI: "bg-progress-bg/80 border-progress-bg",
  SANGEET: "bg-lavender border-lavender",
  COCKTAIL: "bg-pending-bg/70 border-pending-bg",
  WEDDING: "bg-primary-tint/80 border-primary-tint",
  RECEPTION: "bg-pending-bg/80 border-pending-bg",
  CUSTOM: "bg-subtle border-border",
  NONE: "bg-subtle border-border",
};

export const tintOf = (type: EventType | null) => EVENT_TINTS[type ?? "NONE"];
export const typeLabel = (type: EventType | null) => (type ? EVENT_TYPE_LABELS[type] : null);

const dateOnly = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** "Friday, 12 Feb 2027" */
export function dayHeading(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dateOnly(date));
}

/** "Saturday, 13 Feb 2027" for the detail page. */
export const fullDay = dayHeading;

/** "19:30" → "7:30 PM" */
export function clock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "13 Feb" */
export function shortDay(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dateOnly(date));
}

/** "10:00 AM – 1:00 PM", "7:00 PM onwards", "7:00 PM – 1:00 AM (14 Feb)" past midnight. */
export function timeRange(event: Pick<EventView, "startsAt" | "endsAt">, timeZone: string): string {
  const start = utcToZoned(event.startsAt, timeZone);
  if (!event.endsAt) return `${clock(start.time)} onwards`;
  const end = utcToZoned(event.endsAt, timeZone);
  const endText =
    end.date === start.date ? clock(end.time) : `${clock(end.time)} (${shortDay(end.date)})`;
  return `${clock(start.time)} – ${endText}`;
}

/** Local date of an event, for grouping. */
export const eventDate = (event: Pick<EventView, "startsAt">, timeZone: string) =>
  utcToZoned(event.startsAt, timeZone).date;

export type DayGroup = { date: string; events: EventView[] };

/** Events grouped by their local day, in start order. */
export function groupByDay(events: EventView[], timeZone: string): DayGroup[] {
  const groups: DayGroup[] = [];
  const sorted = [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const event of sorted) {
    const date = eventDate(event, timeZone);
    const last = groups[groups.length - 1];
    if (last?.date === date) last.events.push(event);
    else groups.push({ date, events: [event] });
  }
  return groups;
}

/** Case-insensitive search over what people remember about an event. */
export function matchesSearch(event: EventView, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    event.name,
    typeLabel(event.type),
    event.venueName,
    event.address,
    event.dressCode,
    event.theme,
  ]
    .filter(Boolean)
    .some((text) => text!.toLowerCase().includes(q));
}

/** "Lawn Courtyard, Rajpur Road" */
export function venueLine(event: Pick<EventView, "venueName" | "address">): string | null {
  return [event.venueName, event.address].filter(Boolean).join(" · ") || null;
}

export function mapsLink(event: Pick<EventView, "venueName" | "address">): string | null {
  const place = [event.venueName, event.address].filter(Boolean).join(", ");
  return place
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`
    : null;
}
