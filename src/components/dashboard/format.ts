import { countdownLabel, daysBetween } from "@/lib/dates";

const fromDateOnly = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** "Sunday, 14 February 2027" */
export function longDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(fromDateOnly(date));
}

/** "14 Feb" */
export function shortDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(fromDateOnly(date));
}

/** "14 Feb 2027" */
export function mediumDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(fromDateOnly(date));
}

/** "19:30" → "7:30 PM" */
export function clockTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** The countdown headline: "50 days to go", "Today's the day!", "Married 12 days ago". */
export function countdownText(weddingDate: string, today: string): string {
  const label = countdownLabel(weddingDate, today);
  return label === "Today's the day" ? "Today's the day!" : label;
}

/** "due today", "due tomorrow", "due in 5 days", "overdue by 2 days" */
export function dueLabel(dueDate: string, today: string): string {
  const days = daysBetween(today, dueDate);
  if (days === 0) return "due today";
  if (days === 1) return "due tomorrow";
  if (days > 1) return `due in ${days} days`;
  return days === -1 ? "overdue by 1 day" : `overdue by ${-days} days`;
}

/** Whole percent for a progress bar, 0–100. */
export function percent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
}
