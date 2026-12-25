import "server-only";

import mongoose, { type Model, Schema } from "mongoose";

/**
 * `rate_limits` (DECISIONS #3): fixed-window counters. `key` combines the scope,
 * an HMAC of the subject (IP or email, never stored raw) and the window start.
 * The TTL index removes a window once it has ended.
 */
const rateLimitSchema = new Schema(
  {
    key: { type: String, required: true },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { collection: "rate_limits", versionKey: false, strict: "throw" },
);

rateLimitSchema.index({ key: 1 }, { unique: true });
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitDocument = {
  _id: mongoose.Types.ObjectId;
  key: string;
  count: number;
  expiresAt: Date;
};

export const RateLimitModel: Model<RateLimitDocument> =
  (mongoose.models.RateLimit as Model<RateLimitDocument> | undefined) ??
  mongoose.model<RateLimitDocument>("RateLimit", rateLimitSchema);
