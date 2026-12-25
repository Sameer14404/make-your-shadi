import "server-only";

import mongoose, { type Model, Schema } from "mongoose";

import { ROLES, type Role } from "@/modules/memberships/roles";

export const INVITATION_STATUSES = ["PENDING", "ACCEPTED", "REVOKED"] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

/**
 * `wedding_member_invitations` (DATABASE_DESIGN §28–§29). The raw token only
 * exists in the email link; we keep its HMAC (CLAUDE.md). "Expired" is
 * derived from PENDING + expiresAt, not stored.
 */
const invitationSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true, ref: "Wedding" },
    email: { type: String, required: true, trim: true },
    emailNormalized: { type: String, required: true },
    role: { type: String, required: true, enum: ROLES },
    tokenHash: { type: String, required: true },
    status: { type: String, required: true, enum: INVITATION_STATUSES, default: "PENDING" },
    invitedByUserId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    acceptedByUserId: { type: Schema.Types.ObjectId, ref: "User" },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date },
    revokedAt: { type: Date },
  },
  { collection: "wedding_member_invitations", timestamps: true, strict: "throw" },
);

invitationSchema.index({ tokenHash: 1 }, { unique: true });
invitationSchema.index({ weddingId: 1, status: 1 });
invitationSchema.index({ emailNormalized: 1 });
invitationSchema.index({ expiresAt: 1 });
// Only one PENDING invitation per wedding + email (§29).
invitationSchema.index(
  { weddingId: 1, emailNormalized: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING" } },
);

export type InvitationDocument = {
  _id: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  email: string;
  emailNormalized: string;
  role: Role;
  tokenHash: string;
  status: InvitationStatus;
  invitedByUserId: mongoose.Types.ObjectId;
  acceptedByUserId?: mongoose.Types.ObjectId;
  expiresAt: Date;
  acceptedAt?: Date;
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export const InvitationModel: Model<InvitationDocument> =
  (mongoose.models.WeddingMemberInvitation as Model<InvitationDocument> | undefined) ??
  mongoose.model<InvitationDocument>("WeddingMemberInvitation", invitationSchema);
