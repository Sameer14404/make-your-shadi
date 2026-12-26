import "server-only";

import type { Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import type { UserDocument } from "@/modules/users/model";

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
 * The active session's user in one database round trip (session + user
 * joined), instead of two lookups one after the other.
 */
export async function findActiveSessionUser(
  tokenHash: string,
  now = new Date(),
): Promise<UserDocument | null> {
  await connectToDatabase();
  const [row] = await SessionModel.aggregate<{ user: UserDocument }>([
    { $match: { tokenHash, expiresAt: { $gt: now } } },
    { $limit: 1 },
    { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "user" } },
    { $unwind: "$user" },
    { $project: { _id: 0, user: 1 } },
  ]).exec();
  return row?.user ?? null;
}
