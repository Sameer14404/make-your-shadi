import "server-only";

import mongoose, { type InferSchemaType, type Model, Schema } from "mongoose";

/**
 * `sessions` (DATABASE_DESIGN §9–§11). Stores only the HMAC of the session
 * token. The TTL index lets MongoDB delete expired sessions; lookups still
 * check `expiresAt` because the TTL sweep runs only about once a minute.
 */
const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "sessions", timestamps: { createdAt: true, updatedAt: false }, strict: "throw" },
);

sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type SessionDocument = InferSchemaType<typeof sessionSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
};

export const SessionModel: Model<SessionDocument> =
  (mongoose.models.Session as Model<SessionDocument> | undefined) ??
  mongoose.model<SessionDocument>("Session", sessionSchema);
