import "server-only";

import mongoose, { type InferSchemaType, type Model, Schema } from "mongoose";

/** `users` (DATABASE_DESIGN §7). Wedding Members only; guests never get accounts. */
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    /** As typed at signup, for display. */
    email: { type: String, required: true, trim: true },
    /** Trimmed and lowercased; the unique key for one account per email. */
    emailNormalized: { type: String, required: true },
    passwordHash: { type: String, required: true },
  },
  { collection: "users", timestamps: true, strict: "throw" },
);

userSchema.index({ emailNormalized: 1 }, { unique: true });

export type UserDocument = InferSchemaType<typeof userSchema> & { _id: mongoose.Types.ObjectId };

export const UserModel: Model<UserDocument> =
  (mongoose.models.User as Model<UserDocument> | undefined) ??
  mongoose.model<UserDocument>("User", userSchema);
