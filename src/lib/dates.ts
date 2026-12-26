/**
 * Wedding dates are date-only `YYYY-MM-DD` strings (DATABASE_DESIGN §14).
 * "Today" always means today in the wedding's time zone, so the countdown and
 * the "today or later" rule don't change with the viewer's location.
 */

export const DEFAULT_WEDDING_TIME_ZONE = "Asia/Kolkata";

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar date in `YYYY-MM-DD` form (rejects 2027-02-30). */
export function isDateOnly(value: string): boolean {
  const match = DATE_ONLY.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Today's date in `timeZone`, as `YYYY-MM-DD`. */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Whole days from `from` to `to` (both `YYYY-MM-DD`); negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const toUtc = (value: string) => {
    const [y, m, d] = value.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

/** "14 February 2027" */
export function formatWeddingDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** "42 days to go", "1 day to go", "Today's the day" */
export function countdownLabel(weddingDate: string, today: string): string {
  const days = daysBetween(today, weddingDate);
  if (days === 0) return "Today's the day";
  if (days === 1) return "1 day to go";
  if (days > 1) return `${days} days to go`;
  return days === -1 ? "Married yesterday" : `Married ${-days} days ago`;
}

/** Offset of `timeZone` from UTC at `instant`, in minutes (IST → 330). */
export function timeZoneOffsetMinutes(timeZone: string, instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/**
 * A wall-clock date and time in `timeZone` as a UTC instant: what the guest
 * sees on the invitation ("12 Feb, 11:00 AM in India") stored as UTC
 * (DATABASE_DESIGN §33).
 */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  // Two passes settle the offset, also across daylight-saving changes.
  let instant = wall - timeZoneOffsetMinutes(timeZone, new Date(wall)) * 60_000;
  instant = wall - timeZoneOffsetMinutes(timeZone, new Date(instant)) * 60_000;
  return new Date(instant);
}

/** A UTC instant as the local `YYYY-MM-DD` and `HH:MM` in `timeZone`. */
export function utcToZoned(
  instant: Date | string,
  timeZone: string,
): { date: string; time: string } {
  const at = typeof instant === "string" ? new Date(instant) : instant;
  const shifted = new Date(at.getTime() + timeZoneOffsetMinutes(timeZone, at) * 60_000);
  const iso = shifted.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** "IST (UTC+5:30)": the label under event times. */
export function timeZoneLabel(timeZone: string, at: Date = new Date()): string {
  const offset = timeZoneOffsetMinutes(timeZone, at);
  const sign = offset < 0 ? "-" : "+";
  const abs = Math.abs(offset);
  const utc = `UTC${sign}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, "0")}` : ""}`;
  const short =
    new Intl.DateTimeFormat("en-IN", { timeZone, timeZoneName: "short" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value ?? "";
  return short && !short.startsWith("GMT") ? `${short} (${utc})` : utc;
}
