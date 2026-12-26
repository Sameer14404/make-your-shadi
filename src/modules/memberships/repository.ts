import "server-only";

import mongoose, { type ClientSession, type Types } from "mongoose";

import { unassignMemberTasks } from "@/modules/tasks/repository";
import { WeddingModel, type WeddingDocument } from "@/modules/weddings/model";
import { connectToDatabase } from "@/server/db/mongoose";

import { MembershipModel, type MembershipDocument, type Role } from "./model";

/** The signed-in user's membership: where every weddingId comes from. */
export async function findMembershipByUserId(
  userId: Types.ObjectId,
): Promise<MembershipDocument | null> {
  await connectToDatabase();
  return MembershipModel.findOne({ userId }).lean<MembershipDocument>().exec();
}

/**
 * The user's membership and its (not deleted) wedding in one database round
 * trip. The wedding comes only from the user's own membership.
 */
export async function findMembershipWithWedding(
  userId: Types.ObjectId,
): Promise<{ membership: MembershipDocument; wedding: WeddingDocument } | null> {
  await connectToDatabase();
  const [row] = await MembershipModel.aggregate<MembershipDocument & { wedding: WeddingDocument }>([
    { $match: { userId } },
    { $limit: 1 },
    {
      $lookup: {
        from: WeddingModel.collection.collectionName,
        let: { weddingId: "$weddingId" },
        pipeline: [
          { $match: { $expr: { $eq: ["$_id", "$$weddingId"] }, deletedAt: { $exists: false } } },
        ],
        as: "wedding",
      },
    },
    { $unwind: "$wedding" },
  ]).exec();
  if (!row) return null;
  const { wedding, ...membership } = row;
  return { membership, wedding };
}

export async function createMembership(
  input: { userId: Types.ObjectId; weddingId: Types.ObjectId; role: Role; joinedAt: Date },
  session: ClientSession,
): Promise<void> {
  await MembershipModel.create([input], { session });
}

/** All members of one wedding with their account name and email, oldest first. */
export async function listMembersWithUsers(weddingId: Types.ObjectId): Promise<
  Array<{
    _id: Types.ObjectId;
    role: Role;
    joinedAt: Date;
    user: { _id: Types.ObjectId; name: string; email: string } | null;
  }>
> {
  await connectToDatabase();
  return MembershipModel.aggregate([
    { $match: { weddingId } },
    { $sort: { joinedAt: 1, _id: 1 } },
    {
      $lookup: {
        from: "users",
        localField: "userId",
        foreignField: "_id",
        as: "users",
        pipeline: [{ $project: { name: 1, email: 1 } }],
      },
    },
    {
      $project: {
        role: 1,
        joinedAt: 1,
        user: { $ifNull: [{ $first: "$users" }, null] },
      },
    },
  ]).exec();
}

/** Whether this user is a member of this wedding. */
export async function isMemberOfWedding(
  userId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<boolean> {
  await connectToDatabase();
  return (await MembershipModel.exists({ userId, weddingId })) !== null;
}

export type RemoveResult = "removed" | "not-found" | "last-admin";

/**
 * Removes a membership of this wedding, unless it is the wedding's last Admin
 * (PRD §1316, API_DESIGN §28). Writing `membersChangedAt` on the wedding makes
 * concurrent member changes conflict, so two Admins removing each other at
 * once can't both succeed; the transaction retries and sees the new state.
 */
export async function removeMembershipKeepingAnAdmin(
  membershipId: Types.ObjectId,
  weddingId: Types.ObjectId,
  now: Date,
): Promise<RemoveResult> {
  await connectToDatabase();
  let result: RemoveResult = "not-found";
  await mongoose.connection.transaction(async (session) => {
    await WeddingModel.updateOne(
      { _id: weddingId },
      { $set: { membersChangedAt: now } },
      { session },
    ).exec();
    const target = await MembershipModel.findOne({ _id: membershipId, weddingId })
      .session(session)
      .lean<MembershipDocument>()
      .exec();
    if (!target) {
      result = "not-found";
      return;
    }
    if (target.role === "ADMIN") {
      const otherAdmins = await MembershipModel.countDocuments({
        weddingId,
        role: "ADMIN",
        _id: { $ne: membershipId },
      })
        .session(session)
        .exec();
      if (otherAdmins === 0) {
        result = "last-admin";
        return;
      }
    }
    await MembershipModel.deleteOne({ _id: membershipId, weddingId }, { session }).exec();
    await unassignMemberTasks(membershipId, weddingId, session);
    result = "removed";
  });
  return result;
}

export type ChangeRoleResult = "changed" | "unchanged" | "not-found" | "last-admin";

/**
 * Sets a membership's role, unless that would leave the wedding with no Admin
 * (API_DESIGN §27). Same `membersChangedAt` write as removal, so concurrent
 * member changes to one wedding can't both pass the check.
 */
export async function changeRoleKeepingAnAdmin(
  membershipId: Types.ObjectId,
  weddingId: Types.ObjectId,
  role: Role,
  now: Date,
): Promise<ChangeRoleResult> {
  await connectToDatabase();
  let result: ChangeRoleResult = "not-found";
  await mongoose.connection.transaction(async (session) => {
    await WeddingModel.updateOne(
      { _id: weddingId },
      { $set: { membersChangedAt: now } },
      { session },
    ).exec();
    const target = await MembershipModel.findOne({ _id: membershipId, weddingId })
      .session(session)
      .lean<MembershipDocument>()
      .exec();
    if (!target) {
      result = "not-found";
      return;
    }
    if (target.role === role) {
      result = "unchanged";
      return;
    }
    if (target.role === "ADMIN") {
      const otherAdmins = await MembershipModel.countDocuments({
        weddingId,
        role: "ADMIN",
        _id: { $ne: membershipId },
      })
        .session(session)
        .exec();
      if (otherAdmins === 0) {
        result = "last-admin";
        return;
      }
    }
    await MembershipModel.updateOne(
      { _id: membershipId, weddingId },
      { $set: { role } },
      { session },
    ).exec();
    result = "changed";
  });
  return result;
}
