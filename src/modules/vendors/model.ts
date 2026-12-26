import mongoose, { Schema, type Model } from "mongoose";

import { VENDOR_CATEGORIES, type VendorCategory } from "./schemas";

/** `vendors` (DATABASE_DESIGN §49): archived, never deleted (§54). */
const vendorSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true, ref: "Wedding" },
    name: { type: String, required: true },
    category: { type: String, enum: VENDOR_CATEGORIES, required: true },
    contactPerson: String,
    phone: String,
    email: String,
    address: String,
    website: String,
    totalAgreedCostPaise: Number,
    eventIds: { type: [Schema.Types.ObjectId], default: [] },
    notes: String,
    source: { type: String, enum: ["MANUAL", "GOOGLE_PLACES"], required: true },
    googlePlaceId: String,
    archivedAt: Date,
    createdByMembershipId: { type: Schema.Types.ObjectId, ref: "WeddingMembership" },
  },
  { collection: "vendors", timestamps: true, strict: "throw" },
);

vendorSchema.index({ weddingId: 1, category: 1 });
vendorSchema.index({ weddingId: 1, archivedAt: 1, name: 1 });
// One Google place per wedding (DATABASE_DESIGN §53).
vendorSchema.index(
  { weddingId: 1, googlePlaceId: 1 },
  { unique: true, partialFilterExpression: { googlePlaceId: { $type: "string" } } },
);

export type VendorDocument = {
  _id: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  name: string;
  category: VendorCategory;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  website?: string;
  totalAgreedCostPaise?: number;
  eventIds: mongoose.Types.ObjectId[];
  notes?: string;
  source: "MANUAL" | "GOOGLE_PLACES";
  googlePlaceId?: string;
  archivedAt?: Date;
  createdByMembershipId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  __v: number;
};

export const VendorModel: Model<VendorDocument> =
  (mongoose.models.Vendor as Model<VendorDocument>) ??
  mongoose.model<VendorDocument>("Vendor", vendorSchema);
