import { z } from "zod";

import { isDateOnly } from "@/lib/dates";
import { objectIdSchema } from "@/lib/object-id";

/**
 * Expense tracker (PRD 9.15, DATABASE_DESIGN §55–59, API_DESIGN §53–58,
 * DECISIONS #39). Money already spent or committed: not a budget. Amounts
 * are integer paise; expense dates are YYYY-MM-DD calendar days.
 */

export const EXPENSE_CATEGORIES = [
  "VENUE",
  "CATERING",
  "PHOTOGRAPHY",
  "VIDEOGRAPHY",
  "DECORATION",
  "CLOTHING",
  "JEWELLERY",
  "ENTERTAINMENT",
  "INVITATIONS",
  "GIFTS",
  "TRAVEL",
  "MAKEUP",
  "OTHER",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** `OTHER` is shown as "Miscellaneous" (PRD 9.15, DECISIONS #39). */
export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  VENUE: "Venue",
  CATERING: "Catering",
  PHOTOGRAPHY: "Photography",
  VIDEOGRAPHY: "Videography",
  DECORATION: "Decoration",
  CLOTHING: "Clothing",
  JEWELLERY: "Jewellery",
  ENTERTAINMENT: "Entertainment",
  INVITATIONS: "Invitations",
  GIFTS: "Gifts",
  TRAVEL: "Travel",
  MAKEUP: "Makeup",
  OTHER: "Miscellaneous",
};

export const EXPENSE_TITLE_MAX = 200;
export const EXPENSE_NOTES_MAX = 1000;
export const EXPENSE_SEARCH_MAX = 120;
/** ₹1,000 crore: far above any wedding, far below unsafe integers. */
export const MAX_AMOUNT_PAISE = 1_000_000_000_000;
export const EXPENSE_PAGE_DEFAULT = 20;
export const EXPENSE_PAGE_MAX = 100;

export const TITLE_REQUIRED = "Please enter what it was for.";
export const AMOUNT_REQUIRED = "Enter an amount greater than ₹0.";
export const EVENT_NOT_AVAILABLE = "Choose one of this wedding's events";
export const VENDOR_NOT_AVAILABLE = "Choose one of this wedding's current vendors";

const title = z
  .string({ error: TITLE_REQUIRED })
  .trim()
  .min(1, TITLE_REQUIRED)
  .max(EXPENSE_TITLE_MAX, `Use ${EXPENSE_TITLE_MAX} characters or fewer`);
const amountPaise = z
  .number({ error: AMOUNT_REQUIRED })
  .int("Use whole paise")
  .min(1, AMOUNT_REQUIRED)
  .max(MAX_AMOUNT_PAISE, "That amount is too large");
const dateOnly = z.string().refine(isDateOnly, "Choose a valid date");
const category = z.enum(EXPENSE_CATEGORIES, { error: "Choose a category" });
const notes = z
  .string()
  .trim()
  .max(EXPENSE_NOTES_MAX, `Use ${EXPENSE_NOTES_MAX} characters or fewer`);

export const createExpenseSchema = z.strictObject({
  title,
  amountPaise,
  currency: z.literal("INR").default("INR"),
  expenseDate: dateOnly,
  category,
  eventId: objectIdSchema.nullable().optional(),
  vendorId: objectIdSchema.nullable().optional(),
  notes: notes.optional(),
});
export type CreateExpenseInput = z.input<typeof createExpenseSchema>;
export type CreateExpenseData = z.output<typeof createExpenseSchema>;

export const updateExpenseSchema = z
  .strictObject({
    /** The version the form loaded; a newer saved version is a clash (409). */
    version: z.number().int().min(0).optional(),
    title: title.optional(),
    amountPaise: amountPaise.optional(),
    expenseDate: dateOnly.optional(),
    category: category.optional(),
    eventId: objectIdSchema.nullable().optional(),
    vendorId: objectIdSchema.nullable().optional(),
    /** Empty string clears. */
    notes: notes.optional(),
  })
  .refine(
    (input) =>
      Object.entries(input).some(([key, value]) => key !== "version" && value !== undefined),
    { message: "Change at least one detail" },
  );
export type UpdateExpenseInput = z.input<typeof updateExpenseSchema>;
export type UpdateExpenseData = z.output<typeof updateExpenseSchema>;

/** Filters shared by the list and the summary. */
const filterShape = {
  category: category.optional(),
  /** An event id, or "none" for expenses not tied to an event. */
  eventId: z.union([objectIdSchema, z.literal("none")]).optional(),
  vendorId: objectIdSchema.optional(),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  search: z.string().trim().max(EXPENSE_SEARCH_MAX).optional(),
};
const fromBeforeTo = (input: { from?: string; to?: string }) =>
  !input.from || !input.to || input.from <= input.to;

export const listExpensesQuerySchema = z
  .strictObject({
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(EXPENSE_PAGE_MAX).default(EXPENSE_PAGE_DEFAULT),
    ...filterShape,
  })
  .refine(fromBeforeTo, { message: "The start date must be before the end date", path: ["from"] });
export type ListExpensesQuery = z.output<typeof listExpensesQuerySchema>;

export const expenseSummaryQuerySchema = z
  .strictObject(filterShape)
  .refine(fromBeforeTo, { message: "The start date must be before the end date", path: ["from"] });
export type ExpenseSummaryQuery = z.output<typeof expenseSummaryQuerySchema>;

export type ExpenseEventOption = { id: string; name: string; startsAt: string };
export type ExpenseVendorOption = { id: string; name: string };

/** An expense as the team sees it. */
export type ExpenseView = {
  id: string;
  title: string;
  amountPaise: number;
  currency: "INR";
  expenseDate: string;
  category: ExpenseCategory;
  event: { id: string; name: string } | null;
  vendor: { id: string; name: string } | null;
  notes: string | null;
  /** Who added it; null when they've since left the wedding. */
  addedBy: { membershipId: string; name: string } | null;
  createdAt: string;
  version: number;
};

/** GET /api/expenses/summary (API_DESIGN §55), for the whole list or its filters. */
export type ExpenseSummary = {
  totalExpensePaise: number;
  currency: "INR";
  count: number;
  /** Largest first. */
  byCategory: Array<{ category: ExpenseCategory; amountPaise: number; count: number }>;
  lastAddedAt: string | null;
};
