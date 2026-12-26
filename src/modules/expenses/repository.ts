import "server-only";

import type { Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import { ExpenseModel, type ExpenseDocument } from "./model";
import type { ExpenseCategory } from "./schemas";

/** Every query is scoped by weddingId (CLAUDE.md: tenant isolation). */

export type ExpenseFilter = {
  category?: ExpenseCategory;
  /** null = not tied to an event. */
  eventId?: Types.ObjectId | null;
  vendorId?: Types.ObjectId;
  from?: string;
  to?: string;
  search?: string;
};

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matchOf(weddingId: Types.ObjectId, filter: ExpenseFilter): Record<string, unknown> {
  const match: Record<string, unknown> = { weddingId };
  if (filter.category) match.category = filter.category;
  if (filter.eventId !== undefined) match.eventId = filter.eventId ?? null;
  if (filter.vendorId) match.vendorId = filter.vendorId;
  if (filter.from || filter.to) {
    match.expenseDate = {
      ...(filter.from ? { $gte: filter.from } : {}),
      ...(filter.to ? { $lte: filter.to } : {}),
    };
  }
  if (filter.search) {
    // Literal, case-insensitive match; never a user-supplied regex.
    const pattern = new RegExp(escapeRegex(filter.search), "i");
    match.$or = [{ title: pattern }, { notes: pattern }];
  }
  return match;
}

/** Newest expense date first (API_DESIGN §53), then newest added. */
export async function listWeddingExpenses(
  weddingId: Types.ObjectId,
  filter: ExpenseFilter,
  page: { skip: number; limit: number },
): Promise<ExpenseDocument[]> {
  await connectToDatabase();
  return ExpenseModel.find(matchOf(weddingId, filter))
    .sort({ expenseDate: -1, createdAt: -1, _id: -1 })
    .skip(page.skip)
    .limit(page.limit)
    .lean<ExpenseDocument[]>()
    .exec();
}

export async function countWeddingExpenses(
  weddingId: Types.ObjectId,
  filter: ExpenseFilter,
): Promise<number> {
  await connectToDatabase();
  return ExpenseModel.countDocuments(matchOf(weddingId, filter)).exec();
}

export type CategoryTotal = { _id: ExpenseCategory; amountPaise: number; count: number };

export async function expenseTotals(
  weddingId: Types.ObjectId,
  filter: ExpenseFilter,
): Promise<{ byCategory: CategoryTotal[]; lastAddedAt: Date | null }> {
  await connectToDatabase();
  const [byCategory, last] = await Promise.all([
    ExpenseModel.aggregate<CategoryTotal>([
      { $match: matchOf(weddingId, filter) },
      { $group: { _id: "$category", amountPaise: { $sum: "$amountPaise" }, count: { $sum: 1 } } },
      { $sort: { amountPaise: -1, _id: 1 } },
    ]).exec(),
    ExpenseModel.findOne(matchOf(weddingId, filter))
      .sort({ createdAt: -1 })
      .select({ createdAt: 1 })
      .lean<Pick<ExpenseDocument, "createdAt">>()
      .exec(),
  ]);
  return { byCategory, lastAddedAt: last?.createdAt ?? null };
}

export async function findWeddingExpense(
  expenseId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<ExpenseDocument | null> {
  await connectToDatabase();
  return ExpenseModel.findOne({ _id: expenseId, weddingId }).lean<ExpenseDocument>().exec();
}

export async function insertExpense(
  fields: Omit<ExpenseDocument, "_id" | "createdAt" | "updatedAt" | "__v">,
): Promise<ExpenseDocument> {
  await connectToDatabase();
  const created = await ExpenseModel.create(fields);
  return created.toObject() as ExpenseDocument;
}

/** Applies the change only if nobody saved the expense since `version` was read. */
export async function updateExpenseIfUnchanged(
  expenseId: Types.ObjectId,
  weddingId: Types.ObjectId,
  version: number,
  set: Record<string, unknown>,
  unset: string[],
): Promise<ExpenseDocument | null> {
  await connectToDatabase();
  const update: Record<string, unknown> = { $inc: { __v: 1 } };
  if (Object.keys(set).length) update.$set = set;
  if (unset.length) update.$unset = Object.fromEntries(unset.map((key) => [key, 1]));
  return ExpenseModel.findOneAndUpdate({ _id: expenseId, weddingId, __v: version }, update, {
    new: true,
  })
    .lean<ExpenseDocument>()
    .exec();
}

export async function deleteWeddingExpense(
  expenseId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<boolean> {
  await connectToDatabase();
  const { deletedCount } = await ExpenseModel.deleteOne({ _id: expenseId, weddingId }).exec();
  return deletedCount === 1;
}
