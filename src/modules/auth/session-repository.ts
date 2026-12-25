import "server-only";

import type { Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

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
