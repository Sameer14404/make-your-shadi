import "server-only";

import mongoose, { type Model, Schema } from "mongoose";

/**
 * `weddings` (DATABASE_DESIGN §13–§22), the tenant root. Defaults for new
 * weddings are in DECISIONS #24. `gallery.token` is the stable raw gallery
 * token (DECISIONS #1, named in #24); it is never returned by these APIs.
 */
const locationSchema = new Schema(
  {
    formattedAddress: String,
    city: String,
    state: String,
    country: String,
    latitude: Number,
    longitude: Number,
    googlePlaceId: String,
  },
  { _id: false },
);

const weddingSchema = new Schema(
  {
    brideName: { type: String, required: true },
    groomName: { type: String, required: true },
    title: String,
    description: String,
    weddingDate: { type: String, required: true },
    /** Soft "please reply by" date for RSVPs, YYYY-MM-DD (DECISIONS #35). */
    rsvpBy: String,
    timeZone: { type: String, required: true },
    coverImageObjectKey: String,
    location: { type: locationSchema, default: {} },
    website: {
      slug: { type: String, required: true },
      theme: { type: String, required: true, default: "CLASSIC" },
      isPublished: { type: Boolean, required: true, default: false },
      welcomeMessage: String,
    },
    gallery: {
      token: { type: String, required: true },
      isEnabled: { type: Boolean, required: true, default: true },
      guestUploadsEnabled: { type: Boolean, required: true, default: true },
    },
    livestream: {
      youtubeUrl: String,
      isEnabled: { type: Boolean, required: true, default: false },
    },
    createdByUserId: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    deletedAt: Date,
    /**
     * Touched inside every membership change, so concurrent changes to one
     * wedding's members conflict and retry (protects the last-Admin rule).
     */
    membersChangedAt: Date,
  },
  { collection: "weddings", timestamps: true, strict: "throw" },
);

weddingSchema.index({ "website.slug": 1 }, { unique: true });
weddingSchema.index({ "gallery.token": 1 }, { unique: true });
weddingSchema.index({ createdAt: 1 });

export type WeddingDocument = {
  _id: mongoose.Types.ObjectId;
  brideName: string;
  groomName: string;
  title?: string;
  description?: string;
  weddingDate: string;
  rsvpBy?: string;
  timeZone: string;
  coverImageObjectKey?: string;
  location: {
    formattedAddress?: string;
    city?: string;
    state?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
    googlePlaceId?: string;
  };
  website: { slug: string; theme: string; isPublished: boolean; welcomeMessage?: string };
  gallery: { token: string; isEnabled: boolean; guestUploadsEnabled: boolean };
  livestream: { youtubeUrl?: string; isEnabled: boolean };
  createdByUserId: mongoose.Types.ObjectId;
  deletedAt?: Date;
  membersChangedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export const WeddingModel: Model<WeddingDocument> =
  (mongoose.models.Wedding as Model<WeddingDocument> | undefined) ??
  mongoose.model<WeddingDocument>("Wedding", weddingSchema);
