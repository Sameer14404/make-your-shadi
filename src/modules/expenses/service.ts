import "server-only";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import {
  findWeddingEvent,
  findWeddingEventsByIds,
  listWeddingEvents,
} from "@/modules/events/repository";
import { listMembersWithUsers } from "@/modules/memberships/repository";
import {
  findWeddingVendor,
  findWeddingVendorsByIds,
  listWeddingVendors,
} from "@/modules/vendors/repository";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { AppError } from "@/server/http/app-error";
import { pagePagination, type PagePagination } from "@/server/http/responses";

import type { ExpenseDocument } from "./model";
import {
  countWeddingExpenses,
  deleteWeddingExpense,
  expenseTotals,
  findWeddingExpense,
  insertExpense,
  listWeddingExpenses,
  updateExpenseIfUnchanged,
  type ExpenseFilter,
} from "./repository";
import {
  EVENT_NOT_AVAILABLE,
  VENDOR_NOT_AVAILABLE,
  type ExpenseVendorOption,
  EXPENSE_PAGE_DEFAULT,
  type CreateExpenseData,
  type ExpenseEventOption,
  type ExpenseSummary,
  type ExpenseSummaryQuery,
  type ExpenseView,
  type ListExpensesQuery,
  type UpdateExpenseData,
} from "./schemas";

/**
 * Expenses of the signed-in user's wedding (PRD 9.15). Admins and Managers
 * have the same rights. The wedding always comes from the membership; another
 * wedding's expense is a 404 and its events are refused like missing ones.
 */

type Scope = { weddingId: Types.ObjectId; membershipId: Types.ObjectId };

async function scopeOf(user: PublicUser): Promise<Scope> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return {
    weddingId: new Types.ObjectId(current.wedding._id),
    membershipId: new Types.ObjectId(current.membershipId),
  };
}

const expenseNotFound = () => new AppError("NOT_FOUND", "Expense not found");
const expenseConflict = () =>
  new AppError("CONFLICT", "Someone else changed this expense. Reload it and try again.");
const invalid = (field: string, message: string) =>
  new AppError("VALIDATION_ERROR", message, { details: { [field]: message } });

async function viewsOf(weddingId: Types.ObjectId, expenses: ExpenseDocument[]) {
  const eventIds = [
    ...new Set(expenses.flatMap((e) => (e.eventId ? [e.eventId.toString()] : []))),
  ].map((id) => new Types.ObjectId(id));
  const vendorIds = [
    ...new Set(expenses.flatMap((e) => (e.vendorId ? [e.vendorId.toString()] : []))),
  ].map((id) => new Types.ObjectId(id));
  const [events, members, vendors] = await Promise.all([
    findWeddingEventsByIds(weddingId, eventIds),
    listMembersWithUsers(weddingId),
    findWeddingVendorsByIds(weddingId, vendorIds),
  ]);
  const vendorNames = new Map(vendors.map((v) => [v._id.toString(), v.name]));
  const eventNames = new Map(events.map((e) => [e._id.toString(), e.name]));
  const memberNames = new Map(
    members.filter((m) => m.user).map((m) => [m._id.toString(), m.user!.name]),
  );
  return expenses.map((expense): ExpenseView => {
    const eventId = expense.eventId?.toString();
    const addedById = expense.createdByMembershipId.toString();
    const addedByName = memberNames.get(addedById);
    return {
      id: expense._id.toString(),
      title: expense.title,
      amountPaise: expense.amountPaise,
      currency: "INR",
      expenseDate: expense.expenseDate,
      category: expense.category,
      event:
        eventId && eventNames.has(eventId) ? { id: eventId, name: eventNames.get(eventId)! } : null,
      vendor:
        expense.vendorId && vendorNames.has(expense.vendorId.toString())
          ? {
              id: expense.vendorId.toString(),
              name: vendorNames.get(expense.vendorId.toString())!,
            }
          : null,
      notes: expense.notes ?? null,
      addedBy: addedByName ? { membershipId: addedById, name: addedByName } : null,
      createdAt: expense.createdAt.toISOString(),
      version: expense.__v,
    };
  });
}

function filterOf(query: ExpenseSummaryQuery): ExpenseFilter {
  return {
    category: query.category,
    eventId:
      query.eventId === undefined
        ? undefined
        : query.eventId === "none"
          ? null
          : new Types.ObjectId(query.eventId),
    vendorId: query.vendorId ? new Types.ObjectId(query.vendorId) : undefined,
    from: query.from,
    to: query.to,
    search: query.search || undefined,
  };
}

/** GET /api/expenses (API_DESIGN §53): filtered, newest date first, paged. */
export async function listExpenses(
  user: PublicUser,
  query: ListExpensesQuery,
): Promise<{ data: ExpenseView[]; pagination: PagePagination }> {
  const { weddingId } = await scopeOf(user);
  const filter = filterOf(query);
  const [expenses, total] = await Promise.all([
    listWeddingExpenses(weddingId, filter, {
      skip: (query.page - 1) * query.limit,
      limit: query.limit,
    }),
    countWeddingExpenses(weddingId, filter),
  ]);
  return {
    data: await viewsOf(weddingId, expenses),
    pagination: pagePagination(query.page, query.limit, total),
  };
}

/** GET /api/expenses/summary (API_DESIGN §55): the total and the split by category. */
export async function getExpenseSummary(
  user: PublicUser,
  query: ExpenseSummaryQuery = {},
): Promise<ExpenseSummary> {
  const { weddingId } = await scopeOf(user);
  return summaryFor(weddingId, filterOf(query));
}

export async function summaryFor(
  weddingId: Types.ObjectId,
  filter: ExpenseFilter = {},
): Promise<ExpenseSummary> {
  const { byCategory, lastAddedAt } = await expenseTotals(weddingId, filter);
  return {
    totalExpensePaise: byCategory.reduce((sum, row) => sum + row.amountPaise, 0),
    currency: "INR",
    count: byCategory.reduce((sum, row) => sum + row.count, 0),
    byCategory: byCategory.map((row) => ({
      category: row._id,
      amountPaise: row.amountPaise,
      count: row.count,
    })),
    lastAddedAt: lastAddedAt ? lastAddedAt.toISOString() : null,
  };
}

/** The wedding's current events, for the form and the filter. */
export async function expenseEventOptions(user: PublicUser): Promise<ExpenseEventOption[]> {
  const { weddingId } = await scopeOf(user);
  return (await listWeddingEvents(weddingId)).map((event) => ({
    id: event._id.toString(),
    name: event.name,
    startsAt: event.startsAt.toISOString(),
  }));
}

/** A new or changed event link must be one of this wedding's current events. */
async function checkEvent(weddingId: Types.ObjectId, eventId: string) {
  const event = await findWeddingEvent(new Types.ObjectId(eventId), weddingId);
  if (!event || event.archivedAt) throw invalid("eventId", EVENT_NOT_AVAILABLE);
}

/** A new or changed vendor link must be a current vendor of the wedding (DECISIONS #40). */
async function checkVendor(weddingId: Types.ObjectId, vendorId: string) {
  const vendor = await findWeddingVendor(new Types.ObjectId(vendorId), weddingId);
  if (!vendor || vendor.archivedAt) throw invalid("vendorId", VENDOR_NOT_AVAILABLE);
}

/** POST /api/expenses (API_DESIGN §54). The creator comes from the membership. */
export async function createExpense(
  user: PublicUser,
  input: CreateExpenseData,
): Promise<ExpenseView> {
  const { weddingId, membershipId } = await scopeOf(user);
  if (input.eventId) await checkEvent(weddingId, input.eventId);
  if (input.vendorId) await checkVendor(weddingId, input.vendorId);
  const created = await insertExpense({
    weddingId,
    title: input.title,
    amountPaise: input.amountPaise,
    currency: "INR",
    expenseDate: input.expenseDate,
    category: input.category,
    ...(input.eventId ? { eventId: new Types.ObjectId(input.eventId) } : {}),
    ...(input.vendorId ? { vendorId: new Types.ObjectId(input.vendorId) } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
    createdByMembershipId: membershipId,
  });
  const [view] = await viewsOf(weddingId, [created]);
  return view!;
}

/** GET /api/expenses/:id (API_DESIGN §56). */
export async function getExpense(user: PublicUser, expenseId: Types.ObjectId) {
  const { weddingId } = await scopeOf(user);
  const expense = await findWeddingExpense(expenseId, weddingId);
  if (!expense) throw expenseNotFound();
  const [view] = await viewsOf(weddingId, [expense]);
  return view!;
}

/** PATCH /api/expenses/:id (API_DESIGN §57). */
export async function updateExpense(
  user: PublicUser,
  expenseId: Types.ObjectId,
  input: UpdateExpenseData,
): Promise<ExpenseView> {
  const { weddingId } = await scopeOf(user);
  const current = await findWeddingExpense(expenseId, weddingId);
  if (!current) throw expenseNotFound();
  // The form sends the version it loaded: someone else's save since then is a clash.
  if (input.version !== undefined && input.version !== current.__v) throw expenseConflict();

  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  for (const key of ["title", "amountPaise", "expenseDate", "category"] as const) {
    if (input[key] !== undefined) set[key] = input[key];
  }
  if (input.notes !== undefined) {
    if (input.notes) set.notes = input.notes;
    else unset.push("notes");
  }
  // An unchanged link may point at an event archived since; a changed one must be valid now.
  if (input.eventId !== undefined) {
    if (input.eventId === null) unset.push("eventId");
    else if (input.eventId !== current.eventId?.toString()) {
      await checkEvent(weddingId, input.eventId);
      set.eventId = new Types.ObjectId(input.eventId);
    }
  }

  if (input.vendorId !== undefined) {
    if (input.vendorId === null) unset.push("vendorId");
    else if (input.vendorId !== current.vendorId?.toString()) {
      await checkVendor(weddingId, input.vendorId);
      set.vendorId = new Types.ObjectId(input.vendorId);
    }
  }

  const updated = await updateExpenseIfUnchanged(expenseId, weddingId, current.__v, set, unset);
  if (!updated) {
    // Deleted or saved by someone else between our read and write.
    throw (await findWeddingExpense(expenseId, weddingId)) ? expenseConflict() : expenseNotFound();
  }
  const [view] = await viewsOf(weddingId, [updated]);
  return view!;
}

/** DELETE /api/expenses/:id (API_DESIGN §58): hard delete. */
export async function deleteExpense(user: PublicUser, expenseId: Types.ObjectId): Promise<void> {
  const { weddingId } = await scopeOf(user);
  if (!(await deleteWeddingExpense(expenseId, weddingId))) throw expenseNotFound();
}

/** What the Expenses page starts with: the first page, the totals and the events. */
export async function getExpenseBoard(user: PublicUser): Promise<{
  list: { data: ExpenseView[]; total: number };
  summary: ExpenseSummary;
  events: ExpenseEventOption[];
  vendors: ExpenseVendorOption[];
}> {
  const { weddingId } = await scopeOf(user);
  const [expenses, total, summary, events, vendors] = await Promise.all([
    listWeddingExpenses(weddingId, {}, { skip: 0, limit: EXPENSE_PAGE_DEFAULT }),
    countWeddingExpenses(weddingId, {}),
    summaryFor(weddingId),
    listWeddingEvents(weddingId),
    listWeddingVendors(weddingId, {}, { skip: 0, limit: 500 }),
  ]);
  return {
    vendors: vendors.map((v) => ({ id: v._id.toString(), name: v.name })),
    list: { data: await viewsOf(weddingId, expenses), total },
    summary,
    events: events.map((event) => ({
      id: event._id.toString(),
      name: event.name,
      startsAt: event.startsAt.toISOString(),
    })),
  };
}
