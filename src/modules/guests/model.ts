import mongoose, { Schema, type Model } from "mongoose";

import { GUEST_SIDES, RSVP_STATUSES, type GuestSide, type RsvpStatus } from "./schemas";

/**
 * `guests` (DATABASE_DESIGN §41): one invitation per family or group. The
 * stable invitation token (API_DESIGN §44) is never selected by default.
 */
const guestSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true, ref: "Wedding" },
    name: { type: String, required: true },
    email: String,
    emailNormalized: String,
    phone: String,
    /** Bride's / groom's / both (DECISIONS #34). */
    side: { type: String, enum: GUEST_SIDES },
    maxGuests: { type: Number, required: true, default: 1 },
    invitedEventIds: { type: [Schema.Types.ObjectId], default: [] },
    notes: String,
    invitationToken: { type: String, required: true, select: false },
    invitationSentAt: Date,
    lastReminderSentAt: Date,
    reminderCount: { type: Number, required: true, default: 0 },
    /** Set when the last emailed invitation or reminder failed for good (step 7). */
    emailFailedAt: Date,
    rsvpStatus: { type: String, enum: RSVP_STATUSES, required: true, default: "PENDING" },
    attendingCount: { type: Number, default: null },
    /** The guest's optional note with their reply (DECISIONS #35). */
    rsvpMessage: String,
    rsvpUpdatedAt: Date,
  },
  { collection: "guests", timestamps: true, strict: "throw" },
);

guestSchema.index({ invitationToken: 1 }, { unique: true });
guestSchema.index({ weddingId: 1, rsvpStatus: 1 });
guestSchema.index({ weddingId: 1, name: 1 });
guestSchema.index({ weddingId: 1, emailNormalized: 1 });
guestSchema.index({ weddingId: 1, invitedEventIds: 1 });

export type GuestDocument = {
  _id: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  name: string;
  email?: string;
  emailNormalized?: string;
  phone?: string;
  side?: GuestSide;
  maxGuests: number;
  invitedEventIds: mongoose.Types.ObjectId[];
  notes?: string;
  invitationToken?: string;
  invitationSentAt?: Date;
  lastReminderSentAt?: Date;
  reminderCount: number;
  emailFailedAt?: Date;
  rsvpStatus: RsvpStatus;
  attendingCount: number | null;
  rsvpMessage?: string;
  rsvpUpdatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  __v: number;
};

export const GuestModel: Model<GuestDocument> =
  (mongoose.models.Guest as Model<GuestDocument>) ??
  mongoose.model<GuestDocument>("Guest", guestSchema);
