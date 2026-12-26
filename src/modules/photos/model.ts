import mongoose, { Schema, type Model } from "mongoose";

import { UPLOADER_TYPES, type UploaderType } from "./schemas";

/**
 * `photos` (DATABASE_DESIGN §60–64): metadata only; the image lives in
 * Cloudinary under `objectKey` (DECISIONS #37). Signed URLs are never stored.
 */
const photoSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true, ref: "Wedding" },
    /** Album; missing means "Other memories". */
    eventId: { type: Schema.Types.ObjectId, ref: "Event" },
    objectKey: { type: String, required: true },
    originalFilename: String,
    /** Stored format reported by Cloudinary, e.g. "jpg" or "heic". */
    format: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    uploaderType: { type: String, enum: UPLOADER_TYPES, required: true },
    uploadedByMembershipId: { type: Schema.Types.ObjectId, ref: "Membership" },
    /** Member's name at upload, or the guest's optional name (DECISIONS #36). */
    uploaderName: String,
  },
  { collection: "photos", timestamps: true, strict: "throw" },
);

photoSchema.index({ objectKey: 1 }, { unique: true });
photoSchema.index({ weddingId: 1, createdAt: -1, _id: -1 });
photoSchema.index({ weddingId: 1, eventId: 1, createdAt: -1, _id: -1 });

export type PhotoDocument = {
  _id: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  eventId?: mongoose.Types.ObjectId;
  objectKey: string;
  originalFilename?: string;
  format: string;
  sizeBytes: number;
  width: number;
  height: number;
  uploaderType: UploaderType;
  uploadedByMembershipId?: mongoose.Types.ObjectId;
  uploaderName?: string;
  createdAt: Date;
  updatedAt: Date;
};

export const PhotoModel: Model<PhotoDocument> =
  (mongoose.models.Photo as Model<PhotoDocument> | undefined) ??
  mongoose.model<PhotoDocument>("Photo", photoSchema);
