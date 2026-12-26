import "server-only";

import mongoose, { type Types } from "mongoose";

import { createMembership } from "@/modules/memberships/repository";
import { connectToDatabase } from "@/server/db/mongoose";

import { WeddingModel, type WeddingDocument } from "./model";

/**
 * Wedding persistence. Every read takes the weddingId from the caller's
 * membership and filters by `_id` (the weddingId) and `deletedAt`, never by
 * client input (CLAUDE.md, tenant isolation).
 */

export async function findWeddingById(weddingId: Types.ObjectId): Promise<WeddingDocument | null> {
  await connectToDatabase();
  return WeddingModel.findOne({ _id: weddingId, deletedAt: { $exists: false } })
    .lean<WeddingDocument>()
    .exec();
}

/** The wedding behind a gallery link or QR code (not deleted). */
export async function findWeddingByGalleryToken(token: string): Promise<WeddingDocument | null> {
  await connectToDatabase();
  return WeddingModel.findOne({ "gallery.token": token, deletedAt: { $exists: false } })
    .lean<WeddingDocument>()
    .exec();
}

/** Slugs already used that start with `base` (for the collision suffix). */
export async function findSlugsStartingWith(base: string): Promise<string[]> {
  await connectToDatabase();
  const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const docs = await WeddingModel.find(
    { "website.slug": { $regex: `^${escaped}(-\\d+)?$` } },
    { "website.slug": 1 },
  )
    .lean<Array<{ website: { slug: string } }>>()
    .exec();
  return docs.map((doc) => doc.website.slug);
}

export type NewWedding = Omit<
  WeddingDocument,
  "_id" | "createdAt" | "updatedAt" | "website" | "gallery" | "livestream" | "deletedAt"
> & { website: { slug: string }; gallery: { token: string } };

/**
 * Creates the wedding and its first ADMIN membership in one transaction
 * (DATABASE_DESIGN §85): both exist, or neither does.
 */
export async function createWeddingWithAdmin(
  wedding: NewWedding,
  userId: Types.ObjectId,
  now: Date,
): Promise<WeddingDocument> {
  await connectToDatabase();
  let created: WeddingDocument | undefined;
  await mongoose.connection.transaction(async (session) => {
    const [doc] = await WeddingModel.create([wedding], { session });
    await createMembership({ userId, weddingId: doc._id, role: "ADMIN", joinedAt: now }, session);
    created = doc.toObject<WeddingDocument>();
  });
  if (!created) throw new Error("Wedding transaction finished without a wedding");
  return created;
}

/**
 * Applies a details update to the caller's wedding (scoped by `_id` = the
 * membership's weddingId, and not deleted). Returns null if it no longer exists.
 */
export async function updateWeddingFields(
  weddingId: Types.ObjectId,
  set: Record<string, unknown>,
  unset: string[],
): Promise<WeddingDocument | null> {
  await connectToDatabase();
  const update: Record<string, unknown> = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (unset.length > 0) update.$unset = Object.fromEntries(unset.map((key) => [key, 1]));
  return WeddingModel.findOneAndUpdate({ _id: weddingId, deletedAt: { $exists: false } }, update, {
    new: true,
    runValidators: true,
  })
    .lean<WeddingDocument>()
    .exec();
}
