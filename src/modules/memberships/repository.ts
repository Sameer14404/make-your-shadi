import "server-only";

import type { ClientSession, Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import { MembershipModel, type MembershipDocument, type Role } from "./model";

/** The signed-in user's membership: where every weddingId comes from. */
export async function findMembershipByUserId(
  userId: Types.ObjectId,
): Promise<MembershipDocument | null> {
  await connectToDatabase();
  return MembershipModel.findOne({ userId }).lean<MembershipDocument>().exec();
}

export async function createMembership(
  input: { userId: Types.ObjectId; weddingId: Types.ObjectId; role: Role; joinedAt: Date },
  session: ClientSession,
): Promise<void> {
  await MembershipModel.create([input], { session });
}
