import mongoose, { Schema, type Model } from "mongoose";

import { EVENT_TYPES, type EventType } from "./schemas";

/** `events` (DATABASE_DESIGN §31): deleting archives (§34). */
const eventSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true, ref: "Wedding" },
    name: { type: String, required: true },
    type: { type: String, enum: EVENT_TYPES },
    startsAt: { type: Date, required: true },
    endsAt: Date,
    venueName: String,
    address: String,
    description: String,
    dressCode: String,
    /** "Theme & decor" (DECISIONS #31). */
    theme: String,
    coverImageObjectKey: String,
    archivedAt: Date,
  },
  { collection: "events", timestamps: true, strict: "throw" },
);

eventSchema.index({ weddingId: 1, startsAt: 1 });
eventSchema.index({ weddingId: 1, archivedAt: 1 });

export type EventDocument = {
  _id: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  name: string;
  type?: EventType;
  startsAt: Date;
  endsAt?: Date;
  venueName?: string;
  address?: string;
  description?: string;
  dressCode?: string;
  theme?: string;
  coverImageObjectKey?: string;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  __v: number;
};

export const EventModel: Model<EventDocument> =
  (mongoose.models.Event as Model<EventDocument>) ??
  mongoose.model<EventDocument>("Event", eventSchema);
