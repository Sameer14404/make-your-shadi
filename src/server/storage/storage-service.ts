/**
 * Internal photo-storage abstraction (SYSTEM_DESIGN §89, DECISIONS #37).
 * Browsers upload straight to the storage provider with a server-signed
 * request, so photo bytes never pass through the app (API_DESIGN Decision 10).
 * Signed requests and URLs must never be logged or persisted.
 */

/** A form the browser posts the file to, alongside a `file` field. */
export type SignedUpload = {
  uploadUrl: string;
  fields: Record<string, string>;
  expiresAt: Date;
};

/** What the provider answered the browser after an upload (Cloudinary's upload response). */
export type UploadReceipt = {
  objectKey: string;
  version: string;
  /** The provider's signature over objectKey and version. */
  signature: string;
};

/** thumb: square grid tile; view: large, for the viewer; download: the original as a file. */
export type ImageVariant = "thumb" | "view" | "download";

export interface PhotoStorage {
  /** Signs a one-off upload of `objectKey`, limited to the given formats. */
  signUpload(input: { objectKey: string; formats: readonly string[] }): SignedUpload;
  /** True when the receipt really came from the provider for this upload. */
  verifyUpload(receipt: UploadReceipt): boolean;
  /** A signed, unguessable delivery URL. */
  imageUrl(input: {
    objectKey: string;
    format: string;
    variant: ImageVariant;
    /** Download file name, without extension (download only). */
    downloadName?: string;
  }): string;
  /** Removes the image; a missing image is not an error. */
  deleteImage(objectKey: string): Promise<void>;
}
