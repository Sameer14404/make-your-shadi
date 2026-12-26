import { utcToZoned } from "@/lib/dates";

const fromDate = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(fromDate(date));

/** "7:00 PM" from "19:00". */
export function clock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Saturday, 13 Feb 2027 · 7:00 PM" in the wedding's time zone. */
export function eventWhen(startsAt: string, timeZone: string, short = false): string {
  const { date, time } = utcToZoned(startsAt, timeZone);
  const day = short
    ? format(date, { day: "numeric", month: "short" })
    : format(date, { weekday: "long", day: "numeric", month: "short", year: "numeric" });
  return `${day} · ${clock(time)}`;
}

/**
 * The hero's date line: "13 – 14 February 2027" across the guest's events,
 * or the wedding date alone.
 */
export function dateRange(
  weddingDate: string,
  events: { startsAt: string }[],
  timeZone: string,
): string {
  const days = events.map((e) => utcToZoned(e.startsAt, timeZone).date).sort();
  const first = days[0] ?? weddingDate;
  const last = days[days.length - 1] ?? weddingDate;
  const long = (d: string) => format(d, { day: "numeric", month: "long", year: "numeric" });
  if (first === last) return long(first);
  const [fy, fm] = first.split("-");
  const [ly, lm] = last.split("-");
  if (fy === ly && fm === lm) return `${Number(first.slice(8))} – ${long(last)}`;
  if (fy === ly) return `${format(first, { day: "numeric", month: "long" })} – ${long(last)}`;
  return `${long(first)} – ${long(last)}`;
}

/** "20 Jan 2027". */
export const shortDate = (date: string) =>
  format(date, { day: "numeric", month: "short", year: "numeric" });

export const countWord = (n: number) =>
  ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][n] ?? String(n);
