import "server-only";

import mongoose, { type Model, Schema } from "mongoose";

export const ROLES = ["ADMIN", "MANAGER"] as const;
export type Role = (typeof ROLES)[number];

/**
 * `wedding_memberships` (DATABASE_DESIGN §23–§26). The only source of a user's
 * weddingId and role: requests never supply them.
 */
const membershipSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    weddingId: { type: Schema.Types.ObjectId, required: true, ref: "Wedding" },
    role: { type: String, required: true, enum: ROLES },
    joinedAt: { type: Date, required: true },
  },
  { collection: "wedding_memberships", timestamps: true, strict: "throw" },
);

// V1: one user belongs to one wedding (§25).
membershipSchema.index({ userId: 1 }, { unique: true });
membershipSchema.index({ weddingId: 1, userId: 1 }, { unique: true });

export type MembershipDocument = {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  role: Role;
  joinedAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export const MembershipModel: Model<MembershipDocument> =
  (mongoose.models.WeddingMembership as Model<MembershipDocument> | undefined) ??
  mongoose.model<MembershipDocument>("WeddingMembership", membershipSchema);
