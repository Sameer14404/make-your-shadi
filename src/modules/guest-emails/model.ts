import mongoose, { Schema, type Model } from "mongoose";

import {
  EMAIL_JOB_STATUSES,
  EMAIL_JOB_TYPES,
  type EmailJobStatus,
  type EmailJobType,
} from "./schemas";

/**
 * `email_jobs` (DATABASE_DESIGN §66–75): one document per bulk guest email,
 * grouped by batchId. Finished jobs expire after 30 days (§75).
 */
const emailJobSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    type: { type: String, enum: EMAIL_JOB_TYPES, required: true },
    guestId: { type: Schema.Types.ObjectId, required: true },
    batchId: { type: String, required: true },
    idempotencyKey: { type: String, required: true },
    status: { type: String, enum: EMAIL_JOB_STATUSES, required: true, default: "PENDING" },
    /** The couple's personal note (invitations only). */
    note: String,
    /** The member who pressed Send: replies go to them. */
    replyTo: String,
    attempts: { type: Number, required: true, default: 0 },
    nextAttemptAt: { type: Date, required: true },
    lockedAt: Date,
    lockId: String,
    sentAt: Date,
    providerMessageId: String,
    /** A short code, never the provider's message (which can hold addresses). */
    lastError: String,
    expiresAt: Date,
  },
  { collection: "email_jobs", timestamps: true, strict: "throw" },
);

emailJobSchema.index({ idempotencyKey: 1 }, { unique: true });
emailJobSchema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
emailJobSchema.index({ weddingId: 1, status: 1 });
emailJobSchema.index({ weddingId: 1, createdAt: -1 });
emailJobSchema.index({ batchId: 1 });
emailJobSchema.index({ guestId: 1 });
emailJobSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type EmailJobDocument = {
  _id: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  type: EmailJobType;
  guestId: mongoose.Types.ObjectId;
  batchId: string;
  idempotencyKey: string;
  status: EmailJobStatus;
  note?: string;
  replyTo?: string;
  attempts: number;
  nextAttemptAt: Date;
  lockedAt?: Date;
  lockId?: string;
  sentAt?: Date;
  providerMessageId?: string;
  lastError?: string;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export const EmailJobModel: Model<EmailJobDocument> =
  (mongoose.models.EmailJob as Model<EmailJobDocument>) ??
  mongoose.model<EmailJobDocument>("EmailJob", emailJobSchema);

/**
 * Guest emails sent per UTC day, across every wedding: Resend's free plan
 * allows about 100 a day (DECISIONS #38). Old days expire.
 */
const emailUsageSchema = new Schema(
  {
    day: { type: String, required: true },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { collection: "email_daily_usage", strict: "throw" },
);
emailUsageSchema.index({ day: 1 }, { unique: true });
emailUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type EmailUsageDocument = {
  _id: mongoose.Types.ObjectId;
  day: string;
  count: number;
  expiresAt: Date;
};

export const EmailUsageModel: Model<EmailUsageDocument> =
  (mongoose.models.EmailUsage as Model<EmailUsageDocument>) ??
  mongoose.model<EmailUsageDocument>("EmailUsage", emailUsageSchema);
