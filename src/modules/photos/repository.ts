import "server-only";

import type { Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import { PhotoModel, type PhotoDocument } from "./model";
import type { UploaderFilter } from "./schemas";

/** Every query is scoped by weddingId (CLAUDE.md: tenant isolation). */

export type PhotoFilter = {
  /** One album; `other` means no event or an event that's no longer active. */
  album:
    | { kind: "all" }
    | { kind: "event"; eventId: Types.ObjectId }
    | { kind: "other"; activeEventIds: Types.ObjectId[] };
  uploader?: UploaderFilter;
};

export type PhotoCursor = { createdAt: Date; id: Types.ObjectId };

function query(weddingId: Types.ObjectId, filter: PhotoFilter): Record<string, unknown> {
  const where: Record<string, unknown> = { weddingId };
  if (filter.album.kind === "event") where.eventId = filter.album.eventId;
  if (filter.album.kind === "other") where.eventId = { $nin: filter.album.activeEventIds };
  if (filter.uploader === "team") where.uploaderType = "MEMBER";
  if (filter.uploader === "guests") where.uploaderType = "GUEST";
  return where;
}

/** Newest first: createdAt DESC, _id DESC (DATABASE_DESIGN §63). */
export async function listWeddingPhotos(
  weddingId: Types.ObjectId,
  filter: PhotoFilter,
  { cursor, limit }: { cursor?: PhotoCursor; limit: number },
): Promise<PhotoDocument[]> {
  await connectToDatabase();
  const where = query(weddingId, filter);
  if (cursor) {
    where.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
    ];
  }
  return PhotoModel.find(where)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean<PhotoDocument[]>()
    .exec();
}

/** Photo counts per event id ("" for no event). */
export async function countPhotosByEvent(weddingId: Types.ObjectId): Promise<Map<string, number>> {
  await connectToDatabase();
  const rows = await PhotoModel.aggregate<{ _id: Types.ObjectId | null; count: number }>([
    { $match: { weddingId } },
    { $group: { _id: { $ifNull: ["$eventId", null] }, count: { $sum: 1 } } },
  ]).exec();
  return new Map(rows.map((row) => [row._id ? row._id.toString() : "", row.count]));
}

export async function findPhotoByObjectKey(
  weddingId: Types.ObjectId,
  objectKey: string,
): Promise<PhotoDocument | null> {
  await connectToDatabase();
  return PhotoModel.findOne({ weddingId, objectKey }).lean<PhotoDocument>().exec();
}

export async function insertPhoto(
  photo: Omit<PhotoDocument, "_id" | "createdAt" | "updatedAt">,
): Promise<PhotoDocument> {
  await connectToDatabase();
  return (await PhotoModel.create(photo)).toObject<PhotoDocument>();
}

export async function findWeddingPhotos(
  weddingId: Types.ObjectId,
  ids: Types.ObjectId[],
): Promise<PhotoDocument[]> {
  await connectToDatabase();
  return PhotoModel.find({ weddingId, _id: { $in: ids } })
    .lean<PhotoDocument[]>()
    .exec();
}

export async function deleteWeddingPhotos(
  weddingId: Types.ObjectId,
  ids: Types.ObjectId[],
): Promise<number> {
  await connectToDatabase();
  const result = await PhotoModel.deleteMany({ weddingId, _id: { $in: ids } }).exec();
  return result.deletedCount;
}

/** Moves photos to an album; `eventId` null means "Other memories". */
export async function moveWeddingPhotos(
  weddingId: Types.ObjectId,
  ids: Types.ObjectId[],
  eventId: Types.ObjectId | null,
): Promise<number> {
  await connectToDatabase();
  const update = eventId ? { $set: { eventId } } : { $unset: { eventId: 1 } };
  const result = await PhotoModel.updateMany({ weddingId, _id: { $in: ids } }, update).exec();
  return result.matchedCount;
}
