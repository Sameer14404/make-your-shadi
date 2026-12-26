import type { IconName } from "@/components/icons";
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  MAX_AMOUNT_PAISE,
  type ExpenseCategory,
} from "@/modules/expenses/schemas";

/** Small icon per category (Stitch "Expenses — Default"). */
export const CATEGORY_ICONS: Record<ExpenseCategory, IconName> = {
  VENUE: "pin",
  CATERING: "restaurant",
  PHOTOGRAPHY: "camera",
  VIDEOGRAPHY: "video",
  DECORATION: "florist",
  CLOTHING: "dress",
  JEWELLERY: "diamond",
  ENTERTAINMENT: "music",
  INVITATIONS: "mail",
  GIFTS: "gift",
  TRAVEL: "flight",
  MAKEUP: "makeup",
  OTHER: "category",
};

export const CATEGORY_OPTIONS = EXPENSE_CATEGORIES.map((value) => ({
  value,
  label: CATEGORY_LABELS[value],
}));

/**
 * Rupees typed by a person ("1,50,000.5", "₹ 90000") to integer paise, with
 * no floating-point maths. null when it isn't a valid positive amount.
 */
export function parseRupeesToPaise(text: string): number | null {
  const cleaned = text.replace(/[₹,\s]/g, "");
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const rupees = BigInt(match[1]!);
  const paise = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  const total = rupees * BigInt(100) + paise;
  if (total <= BigInt(0) || total > BigInt(MAX_AMOUNT_PAISE)) return null;
  return Number(total);
}

/** Paise back to what the amount field shows when editing: "150000" or "150000.50". */
export function paiseToRupeeText(paise: number): string {
  const rupees = Math.trunc(paise / 100);
  const rest = paise % 100;
  return rest ? `${rupees}.${String(rest).padStart(2, "0")}` : String(rupees);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-01-12" → "12 Jan 2027". */
export function formatExpenseDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}

/** "2027-01-12" → "12 Jan". */
export function shortDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}`;
}

/** Calendar arithmetic on YYYY-MM-DD, in UTC so it never shifts a day. */
export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export type DateRange = "" | "7d" | "30d" | "month" | "custom";

export const DATE_RANGE_OPTIONS: { value: Exclude<DateRange, "">; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "custom", label: "Custom range…" },
];

/** The from/to days a date range means, counted from the wedding's today. */
export function rangeDates(
  range: DateRange,
  today: string,
  custom: { from: string; to: string },
): { from?: string; to?: string } {
  switch (range) {
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "month":
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case "custom": {
      // Typed the wrong way round: treat it as the same range.
      const [from, to] =
        custom.from && custom.to && custom.from > custom.to
          ? [custom.to, custom.from]
          : [custom.from, custom.to];
      return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
    }
    default:
      return {};
  }
}

export type ExpenseFilters = {
  category: "" | ExpenseCategory;
  eventId: string;
  range: DateRange;
  from: string;
  to: string;
};

export const NO_FILTERS: ExpenseFilters = {
  category: "",
  eventId: "",
  range: "",
  from: "",
  to: "",
};

export function activeFilterCount(filters: ExpenseFilters): number {
  return [filters.category, filters.eventId, filters.range].filter(Boolean).length;
}

/** The API query for the filters and search ("" when there's none). */
export function filterQuery(filters: ExpenseFilters, search: string, today: string): string {
  const params = new URLSearchParams();
  if (filters.category) params.set("category", filters.category);
  if (filters.eventId) params.set("eventId", filters.eventId);
  const { from, to } = rangeDates(filters.range, today, filters);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (search.trim()) params.set("search", search.trim());
  return params.toString();
}

/** Share of the total, rounded; "<1%" for a sliver. */
export function shareOf(part: number, total: number): string {
  if (!total) return "0%";
  const percent = Math.round((part / total) * 100);
  return percent === 0 && part > 0 ? "<1%" : `${percent}%`;
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
