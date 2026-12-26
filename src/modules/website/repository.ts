import "server-only";

import type { Types } from "mongoose";

import { WeddingModel, type WeddingDocument, type WebsiteImage } from "@/modules/weddings/model";
import { connectToDatabase } from "@/server/db/mongoose";

import { MAX_WEBSITE_PHOTOS } from "./schemas";

/**
 * Website persistence. The website lives on the wedding document; every write
 * is scoped by the caller's own weddingId (CLAUDE.md, tenant isolation).
 */

const live = (weddingId: Types.ObjectId) => ({ _id: weddingId, deletedAt: { $exists: false } });

/** The wedding behind a public website address (not deleted; published or not). */
export async function findWeddingBySlug(slug: string): Promise<WeddingDocument | null> {
  await connectToDatabase();
  return WeddingModel.findOne({ "website.slug": slug, deletedAt: { $exists: false } })
    .lean<WeddingDocument>()
    .exec();
}

/**
 * Adds a photo unless the website already has the most it may hold. Checked in
 * the same update, so two uploads at once can't pass the limit.
 */
export async function pushWebsitePhoto(
  weddingId: Types.ObjectId,
  photo: WebsiteImage,
): Promise<WeddingDocument | null> {
  await connectToDatabase();
  return WeddingModel.findOneAndUpdate(
    { ...live(weddingId), [`website.photos.${MAX_WEBSITE_PHOTOS - 1}`]: { $exists: false } },
    { $push: { "website.photos": photo } },
    { new: true, runValidators: true },
  )
    .lean<WeddingDocument>()
    .exec();
}

/** Sets the cover and returns the wedding as it was, to remove the old image. */
export async function replaceWebsiteCover(
  weddingId: Types.ObjectId,
  cover: WebsiteImage,
): Promise<WeddingDocument | null> {
  await connectToDatabase();
  return WeddingModel.findOneAndUpdate(
    live(weddingId),
    { $set: { "website.cover": cover } },
    { new: false, runValidators: true },
  )
    .lean<WeddingDocument>()
    .exec();
}

/** Removes one photo; returns the wedding as it was, or null if not there. */
export async function pullWebsitePhoto(
  weddingId: Types.ObjectId,
  photoId: Types.ObjectId,
): Promise<WeddingDocument | null> {
  await connectToDatabase();
  return WeddingModel.findOneAndUpdate(
    { ...live(weddingId), "website.photos._id": photoId },
    { $pull: { "website.photos": { _id: photoId } } },
    { new: false },
  )
    .lean<WeddingDocument>()
    .exec();
}

/**
 * Writes reordered photos only if the set of photos is still the one the
 * caller saw (a photo added or removed meanwhile makes this a no-op).
 */
export async function setWebsitePhotosIfSame(
  weddingId: Types.ObjectId,
  expectedIds: Types.ObjectId[],
  photos: NonNullable<WeddingDocument["website"]["photos"]>,
): Promise<boolean> {
  await connectToDatabase();
  const result = await WeddingModel.updateOne(
    {
      ...live(weddingId),
      "website.photos": { $size: expectedIds.length },
      ...(expectedIds.length > 0 ? { "website.photos._id": { $all: expectedIds } } : {}),
    },
    { $set: { "website.photos": photos } },
    { runValidators: true },
  ).exec();
  return result.matchedCount === 1;
}
