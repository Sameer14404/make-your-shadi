import "server-only";

import type { Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import { EventModel, type EventDocument } from "./model";

/** Every query is scoped by weddingId (CLAUDE.md: tenant isolation). */

export async function listWeddingEvents(
  weddingId: Types.ObjectId,
  { includeArchived = false, from, to }: { includeArchived?: boolean; from?: Date; to?: Date } = {},
): Promise<EventDocument[]> {
  await connectToDatabase();
  const filter: Record<string, unknown> = { weddingId };
  if (!includeArchived) filter.archivedAt = { $exists: false };
  if (from || to) {
    filter.startsAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
  }
  return EventModel.find(filter).sort({ startsAt: 1, _id: 1 }).lean<EventDocument[]>().exec();
}

export async function countActiveEvents(weddingId: Types.ObjectId): Promise<number> {
  await connectToDatabase();
  return EventModel.countDocuments({ weddingId, archivedAt: { $exists: false } }).exec();
}

export async function findWeddingEvent(
  eventId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<EventDocument | null> {
  await connectToDatabase();
  return EventModel.findOne({ _id: eventId, weddingId }).lean<EventDocument>().exec();
}

export async function insertEvent(
  weddingId: Types.ObjectId,
  fields: Omit<EventDocument, "_id" | "weddingId" | "createdAt" | "updatedAt" | "__v">,
): Promise<EventDocument> {
  await connectToDatabase();
  const created = await EventModel.create({ ...fields, weddingId });
  return created.toObject() as EventDocument;
}

/**
 * Applies `set`/`unset` only if the event is still at `version` and not
 * archived, so two people editing at once can't silently overwrite each
 * other (API_DESIGN §32). Returns the updated event, or null if it changed.
 */
export async function updateEventIfUnchanged(
  eventId: Types.ObjectId,
  weddingId: Types.ObjectId,
  version: number,
  set: Record<string, unknown>,
  unset: string[],
): Promise<EventDocument | null> {
  await connectToDatabase();
  const update: Record<string, unknown> = { $inc: { __v: 1 } };
  if (Object.keys(set).length) update.$set = set;
  if (unset.length) update.$unset = Object.fromEntries(unset.map((key) => [key, 1]));
  return EventModel.findOneAndUpdate(
    { _id: eventId, weddingId, __v: version, archivedAt: { $exists: false } },
    update,
    { new: true },
  )
    .lean<EventDocument>()
    .exec();
}

/** Archives (never deletes) an event; already archived stays as it was. */
export async function archiveWeddingEvent(
  eventId: Types.ObjectId,
  weddingId: Types.ObjectId,
  now: Date,
): Promise<EventDocument | null> {
  await connectToDatabase();
  await EventModel.updateOne(
    { _id: eventId, weddingId, archivedAt: { $exists: false } },
    { $set: { archivedAt: now }, $inc: { __v: 1 } },
  ).exec();
  return findWeddingEvent(eventId, weddingId);
}

/** Events of this wedding among `ids` (archived too): for task summaries. */
export async function findWeddingEventsByIds(
  weddingId: Types.ObjectId,
  ids: Types.ObjectId[],
): Promise<EventDocument[]> {
  if (ids.length === 0) return [];
  await connectToDatabase();
  return EventModel.find({ weddingId, _id: { $in: ids } })
    .lean<EventDocument[]>()
    .exec();
}
