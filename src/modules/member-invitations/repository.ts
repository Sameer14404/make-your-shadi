import "server-only";

import mongoose, { type Types } from "mongoose";

import { createMembership } from "@/modules/memberships/repository";
import type { Role } from "@/modules/memberships/roles";
import { connectToDatabase } from "@/server/db/mongoose";

import { InvitationModel, type InvitationDocument } from "./model";

/**
 * Invitation persistence. Admin-side queries are always scoped by the
 * caller's weddingId (from their membership). The public side looks up by
 * token hash only.
 */

export async function findPendingInvitation(
  weddingId: Types.ObjectId,
  emailNormalized: string,
): Promise<InvitationDocument | null> {
  await connectToDatabase();
  return InvitationModel.findOne({ weddingId, emailNormalized, status: "PENDING" })
    .lean<InvitationDocument>()
    .exec();
}

export async function listPendingInvitations(
  weddingId: Types.ObjectId,
): Promise<InvitationDocument[]> {
  await connectToDatabase();
  return InvitationModel.find({ weddingId, status: "PENDING" })
    .sort({ createdAt: -1 })
    .lean<InvitationDocument[]>()
    .exec();
}

export async function createInvitation(input: {
  weddingId: Types.ObjectId;
  email: string;
  emailNormalized: string;
  role: Role;
  tokenHash: string;
  invitedByUserId: Types.ObjectId;
  expiresAt: Date;
}): Promise<InvitationDocument> {
  await connectToDatabase();
  const doc = await InvitationModel.create(input);
  return doc.toObject<InvitationDocument>();
}

/** Used when its email couldn't be sent: the link never reached anyone. */
export async function deleteInvitation(id: Types.ObjectId): Promise<void> {
  await connectToDatabase();
  await InvitationModel.deleteOne({ _id: id, status: "PENDING" }).exec();
}

/** PENDING → REVOKED in the caller's wedding. Returns false if there was none. */
export async function revokeInvitation(
  id: Types.ObjectId,
  weddingId: Types.ObjectId,
  now: Date,
): Promise<boolean> {
  await connectToDatabase();
  const result = await InvitationModel.updateOne(
    { _id: id, weddingId, status: "PENDING" },
    { $set: { status: "REVOKED", revokedAt: now } },
  ).exec();
  return result.modifiedCount === 1;
}

/** Any PENDING, unexpired invitation for this email, in any wedding. */
export async function hasUsableInvitationForEmail(
  emailNormalized: string,
  now: Date,
): Promise<boolean> {
  await connectToDatabase();
  const found = await InvitationModel.exists({
    emailNormalized,
    status: "PENDING",
    expiresAt: { $gt: now },
  });
  return found !== null;
}

export async function findInvitationByTokenHash(
  tokenHash: string,
): Promise<InvitationDocument | null> {
  await connectToDatabase();
  return InvitationModel.findOne({ tokenHash }).lean<InvitationDocument>().exec();
}

/**
 * Marks the invitation ACCEPTED and creates the membership in one transaction
 * (DATABASE_DESIGN §86). Returns false if the invitation stopped being PENDING
 * meanwhile (a concurrent accept or a revoke). A second membership for the
 * user fails on the unique userId index.
 */
export async function acceptInvitationAtomically(
  invitation: InvitationDocument,
  userId: Types.ObjectId,
  now: Date,
): Promise<boolean> {
  await connectToDatabase();
  let accepted = false;
  await mongoose.connection.transaction(async (session) => {
    const result = await InvitationModel.updateOne(
      { _id: invitation._id, status: "PENDING", expiresAt: { $gt: now } },
      { $set: { status: "ACCEPTED", acceptedByUserId: userId, acceptedAt: now } },
      { session },
    ).exec();
    if (result.modifiedCount !== 1) {
      accepted = false;
      return;
    }
    await createMembership(
      { userId, weddingId: invitation.weddingId, role: invitation.role, joinedAt: now },
      session,
    );
    accepted = true;
  });
  return accepted;
}
