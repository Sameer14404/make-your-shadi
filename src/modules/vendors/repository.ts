import "server-only";

import type { Types } from "mongoose";

import { ExpenseModel } from "@/modules/expenses/model";
import { connectToDatabase } from "@/server/db/mongoose";

import { VendorModel, type VendorDocument } from "./model";
import type { VendorCategory } from "./schemas";

/** Every query is scoped by weddingId (CLAUDE.md: tenant isolation). */

export type VendorFilter = {
  category?: VendorCategory;
  search?: string;
  includeArchived?: boolean;
};

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matchOf(weddingId: Types.ObjectId, filter: VendorFilter): Record<string, unknown> {
  const match: Record<string, unknown> = { weddingId };
  if (!filter.includeArchived) match.archivedAt = { $exists: false };
  if (filter.category) match.category = filter.category;
  if (filter.search) {
    const pattern = new RegExp(escapeRegex(filter.search), "i");
    match.$or = [{ name: pattern }, { contactPerson: pattern }, { notes: pattern }];
  }
  return match;
}

/** Current vendors first, then by name. */
export async function listWeddingVendors(
  weddingId: Types.ObjectId,
  filter: VendorFilter,
  page: { skip: number; limit: number },
): Promise<VendorDocument[]> {
  await connectToDatabase();
  return VendorModel.aggregate<VendorDocument>([
    { $match: matchOf(weddingId, filter) },
    { $addFields: { _archived: { $cond: [{ $ifNull: ["$archivedAt", false] }, 1, 0] } } },
    { $sort: { _archived: 1, name: 1, _id: 1 } },
    { $skip: page.skip },
    { $limit: page.limit },
    { $project: { _archived: 0 } },
  ])
    .collation({ locale: "en", strength: 2 })
    .exec();
}

export async function countWeddingVendors(
  weddingId: Types.ObjectId,
  filter: VendorFilter,
): Promise<number> {
  await connectToDatabase();
  return VendorModel.countDocuments(matchOf(weddingId, filter)).exec();
}

export async function findWeddingVendor(
  vendorId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<VendorDocument | null> {
  await connectToDatabase();
  return VendorModel.findOne({ _id: vendorId, weddingId }).lean<VendorDocument>().exec();
}

export async function findWeddingVendorsByIds(
  weddingId: Types.ObjectId,
  ids: Types.ObjectId[],
): Promise<Pick<VendorDocument, "_id" | "name">[]> {
  if (!ids.length) return [];
  await connectToDatabase();
  return VendorModel.find({ weddingId, _id: { $in: ids } })
    .select({ name: 1 })
    .lean<Pick<VendorDocument, "_id" | "name">[]>()
    .exec();
}

/** Which of these Google places the wedding already has (archived ones too). */
export async function placesInWedding(
  weddingId: Types.ObjectId,
  placeIds: string[],
): Promise<Set<string>> {
  if (!placeIds.length) return new Set();
  await connectToDatabase();
  const found = await VendorModel.find({ weddingId, googlePlaceId: { $in: placeIds } })
    .select({ googlePlaceId: 1 })
    .lean<{ googlePlaceId: string }[]>()
    .exec();
  return new Set(found.map((v) => v.googlePlaceId));
}

export async function insertVendor(
  fields: Omit<VendorDocument, "_id" | "createdAt" | "updatedAt" | "__v">,
): Promise<VendorDocument> {
  await connectToDatabase();
  const created = await VendorModel.create(fields);
  return created.toObject() as VendorDocument;
}

export async function updateVendorIfUnchanged(
  vendorId: Types.ObjectId,
  weddingId: Types.ObjectId,
  version: number,
  set: Record<string, unknown>,
  unset: string[],
): Promise<VendorDocument | null> {
  await connectToDatabase();
  const update: Record<string, unknown> = { $inc: { __v: 1 } };
  if (Object.keys(set).length) update.$set = set;
  if (unset.length) update.$unset = Object.fromEntries(unset.map((key) => [key, 1]));
  return VendorModel.findOneAndUpdate({ _id: vendorId, weddingId, __v: version }, update, {
    new: true,
  })
    .lean<VendorDocument>()
    .exec();
}

/** Sum of linked expenses per vendor. */
export async function spentPerVendor(
  weddingId: Types.ObjectId,
  vendorIds: Types.ObjectId[],
): Promise<Map<string, number>> {
  if (!vendorIds.length) return new Map();
  await connectToDatabase();
  const rows = await ExpenseModel.aggregate<{ _id: Types.ObjectId; spent: number }>([
    { $match: { weddingId, vendorId: { $in: vendorIds } } },
    { $group: { _id: "$vendorId", spent: { $sum: "$amountPaise" } } },
  ]).exec();
  return new Map(rows.map((row) => [row._id.toString(), row.spent]));
}

/** Totals for the summary strip: agreed across current vendors, spent with any vendor. */
export async function vendorTotals(weddingId: Types.ObjectId): Promise<{
  count: number;
  agreedPaise: number;
  spentPaise: number;
}> {
  await connectToDatabase();
  const [agreed, spent] = await Promise.all([
    VendorModel.aggregate<{ count: number; agreed: number }>([
      { $match: { weddingId, archivedAt: { $exists: false } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          agreed: { $sum: { $ifNull: ["$totalAgreedCostPaise", 0] } },
        },
      },
    ]).exec(),
    ExpenseModel.aggregate<{ spent: number }>([
      { $match: { weddingId, vendorId: { $type: "objectId" } } },
      { $group: { _id: null, spent: { $sum: "$amountPaise" } } },
    ]).exec(),
  ]);
  return {
    count: agreed[0]?.count ?? 0,
    agreedPaise: agreed[0]?.agreed ?? 0,
    spentPaise: spent[0]?.spent ?? 0,
  };
}
