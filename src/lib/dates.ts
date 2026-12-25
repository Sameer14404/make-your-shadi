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
