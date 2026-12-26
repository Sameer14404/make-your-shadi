import "server-only";

import type { Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import { MembershipModel, type MembershipDocument } from "@/modules/memberships/model";
import { UserModel, type UserDocument } from "@/modules/users/model";
import type { MembershipWithWedding } from "@/modules/weddings/current-handoff";
import { WeddingModel, type WeddingDocument } from "@/modules/weddings/model";

import { SessionModel, type SessionDocument } from "./session-model";

export async function createSession(input: {
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
}): Promise<void> {
  await connectToDatabase();
  await SessionModel.create(input);
}

/** An unexpired session for this token hash, or null. */
export async function findActiveSession(
  tokenHash: string,
  now = new Date(),
): Promise<SessionDocument | null> {
  await connectToDatabase();
  return SessionModel.findOne({ tokenHash, expiresAt: { $gt: now } })
    .lean<SessionDocument>()
    .exec();
}

export async function deleteSession(tokenHash: string): Promise<boolean> {
  await connectToDatabase();
  const result = await SessionModel.deleteOne({ tokenHash }).exec();
  return result.deletedCount > 0;
}

/**
 * The active session's user, plus their membership and (not deleted) wedding,
 * in one database round trip. The wedding comes only from the user's own
 * membership, never from the request.
 */
export async function findActiveSessionUser(
  tokenHash: string,
  now = new Date(),
): Promise<{ user: UserDocument; current: MembershipWithWedding } | null> {
  await connectToDatabase();
  const [row] = await SessionModel.aggregate<{
    user: UserDocument;
    membership?: MembershipDocument;
    wedding?: WeddingDocument;
  }>([
    { $match: { tokenHash, expiresAt: { $gt: now } } },
    { $limit: 1 },
    {
      $lookup: {
        from: UserModel.collection.collectionName,
        localField: "userId",
        foreignField: "_id",
        as: "user",
      },
    },
    { $unwind: "$user" },
    {
      $lookup: {
        from: MembershipModel.collection.collectionName,
        localField: "user._id",
        foreignField: "userId",
        pipeline: [{ $limit: 1 }],
        as: "membership",
      },
    },
    { $unwind: { path: "$membership", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: WeddingModel.collection.collectionName,
        let: { weddingId: "$membership.weddingId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$weddingId"] }, deletedAt: { $exists: false } } },
        ],
        as: "wedding",
      },
    },
    { $unwind: { path: "$wedding", preserveNullAndEmptyArrays: true } },
    { $project: { _id: 0, user: 1, membership: 1, wedding: 1 } },
  ]).exec();
  if (!row) return null;
  const current =
    row.membership && row.wedding ? { membership: row.membership, wedding: row.wedding } : null;
  return { user: row.user, current };
}
