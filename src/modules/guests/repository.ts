import "server-only";

import type { Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import { GuestModel, type GuestDocument } from "./model";
import type { GuestSide, RsvpStatus } from "./schemas";

/** Every team query is scoped by weddingId (CLAUDE.md: tenant isolation). */

export type GuestFilter = {
  search?: string;
  rsvpStatus?: RsvpStatus;
  eventId?: Types.ObjectId;
  side?: GuestSide;
  invitationSent?: boolean;
  emailFailed?: boolean;
};

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matchOf(weddingId: Types.ObjectId, filter: GuestFilter): Record<string, unknown> {
  const match: Record<string, unknown> = { weddingId };
  if (filter.rsvpStatus) match.rsvpStatus = filter.rsvpStatus;
  if (filter.side) match.side = filter.side;
  if (filter.eventId) match.invitedEventIds = filter.eventId;
  if (filter.invitationSent !== undefined) {
    match.invitationSentAt = filter.invitationSent ? { $ne: null } : null;
  }
  if (filter.emailFailed !== undefined) {
    match.emailFailedAt = filter.emailFailed ? { $ne: null } : null;
  }
  if (filter.search) {
    // Literal, case-insensitive match (API_DESIGN §39); never a user regex.
    const pattern = new RegExp(escapeRegex(filter.search), "i");
    match.$or = [{ name: pattern }, { email: pattern }, { phone: pattern }];
  }
  return match;
}

export async function listWeddingGuests(
  weddingId: Types.ObjectId,
  filter: GuestFilter,
  page: { skip: number; limit: number },
): Promise<GuestDocument[]> {
  await connectToDatabase();
  return GuestModel.find(matchOf(weddingId, filter))
    .collation({ locale: "en", strength: 2 })
    .sort({ name: 1, _id: 1 })
    .skip(page.skip)
    .limit(page.limit)
    .lean<GuestDocument[]>()
    .exec();
}

export async function countWeddingGuests(
  weddingId: Types.ObjectId,
  filter: GuestFilter = {},
): Promise<number> {
  await connectToDatabase();
  return GuestModel.countDocuments(matchOf(weddingId, filter)).exec();
}

export async function findWeddingGuest(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<GuestDocument | null> {
  await connectToDatabase();
  return GuestModel.findOne({ _id: guestId, weddingId }).lean<GuestDocument>().exec();
}

/** The stable token, read only for sharing (API_DESIGN §45). */
export async function findWeddingGuestToken(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<string | null> {
  await connectToDatabase();
  const doc = await GuestModel.findOne({ _id: guestId, weddingId })
    .select("+invitationToken")
    .lean<GuestDocument>()
    .exec();
  return doc?.invitationToken ?? null;
}

export async function insertGuest(fields: Record<string, unknown>): Promise<GuestDocument> {
  await connectToDatabase();
  const doc = await GuestModel.create(fields);
  const created = doc.toObject() as GuestDocument;
  // The secret never travels further than this layer.
  delete created.invitationToken;
  return created;
}

export async function updateGuestIfUnchanged(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
  version: number,
  set: Record<string, unknown>,
  unset: string[],
  /** Extra guard, e.g. attending count still fits the new party size. */
  guard: Record<string, unknown> = {},
): Promise<GuestDocument | null> {
  await connectToDatabase();
  const update: Record<string, unknown> = { $inc: { __v: 1 } };
  if (Object.keys(set).length) update.$set = set;
  if (unset.length) update.$unset = Object.fromEntries(unset.map((key) => [key, 1]));
  return GuestModel.findOneAndUpdate({ _id: guestId, weddingId, __v: version, ...guard }, update, {
    returnDocument: "after",
  })
    .lean<GuestDocument>()
    .exec();
}

export async function deleteWeddingGuest(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<boolean> {
  await connectToDatabase();
  const result = await GuestModel.deleteOne({ _id: guestId, weddingId }).exec();
  return result.deletedCount === 1;
}

export type RsvpCounts = {
  totalGuests: number;
  pending: number;
  attending: number;
  notAttending: number;
  peopleAttending: number;
  peopleInvited: number;
};

/** RSVP summary (API_DESIGN §52), optionally for one event's guests. */
export async function rsvpCounts(
  weddingId: Types.ObjectId,
  eventId?: Types.ObjectId,
): Promise<RsvpCounts> {
  await connectToDatabase();
  const match: Record<string, unknown> = { weddingId };
  if (eventId) match.invitedEventIds = eventId;
  const rows = await GuestModel.aggregate<{
    _id: RsvpStatus;
    groups: number;
    attending: number;
    invited: number;
  }>([
    { $match: match },
    {
      $group: {
        _id: "$rsvpStatus",
        groups: { $sum: 1 },
        attending: { $sum: { $ifNull: ["$attendingCount", 0] } },
        invited: { $sum: "$maxGuests" },
      },
    },
  ]).exec();
  const of = (status: RsvpStatus) => rows.find((row) => row._id === status);
  return {
    totalGuests: rows.reduce((sum, row) => sum + row.groups, 0),
    pending: of("PENDING")?.groups ?? 0,
    attending: of("ATTENDING")?.groups ?? 0,
    notAttending: of("NOT_ATTENDING")?.groups ?? 0,
    peopleAttending: of("ATTENDING")?.attending ?? 0,
    peopleInvited: rows.reduce((sum, row) => sum + row.invited, 0),
  };
}

/** Public: resolve an invitation by its token. Not scoped: the token is the key. */
export async function findGuestByToken(token: string): Promise<GuestDocument | null> {
  await connectToDatabase();
  return GuestModel.findOne({ invitationToken: token }).lean<GuestDocument>().exec();
}

/** Public RSVP write: same token, same version, reply still fits the party. */
export async function saveRsvpIfUnchanged(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
  token: string,
  version: number,
  reply: { rsvpStatus: RsvpStatus; attendingCount: number; rsvpMessage: string | null },
  now: Date,
): Promise<GuestDocument | null> {
  await connectToDatabase();
  const set: Record<string, unknown> = {
    rsvpStatus: reply.rsvpStatus,
    attendingCount: reply.attendingCount,
    rsvpUpdatedAt: now,
  };
  const update: Record<string, unknown> = { $set: set, $inc: { __v: 1 } };
  if (reply.rsvpMessage) set.rsvpMessage = reply.rsvpMessage;
  else update.$unset = { rsvpMessage: 1 };
  return GuestModel.findOneAndUpdate(
    {
      _id: guestId,
      weddingId,
      invitationToken: token,
      __v: version,
      maxGuests: { $gte: reply.attendingCount },
    },
    update,
    { returnDocument: "after" },
  )
    .lean<GuestDocument>()
    .exec();
}

/** People invited (sum of party sizes) per event, for the dashboard's event cards. */
export async function peopleInvitedPerEvent(
  weddingId: Types.ObjectId,
): Promise<Map<string, number>> {
  await connectToDatabase();
  const rows = await GuestModel.aggregate<{ _id: Types.ObjectId; people: number }>([
    { $match: { weddingId } },
    { $unwind: "$invitedEventIds" },
    { $group: { _id: "$invitedEventIds", people: { $sum: "$maxGuests" } } },
  ]).exec();
  return new Map(rows.map((row) => [row._id.toString(), row.people]));
}
