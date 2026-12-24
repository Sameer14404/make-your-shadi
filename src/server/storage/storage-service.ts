/**
 * Internal object-storage abstraction (SYSTEM_DESIGN §89). Browsers upload and
 * download directly with short-lived signed URLs. Binaries never pass through the
 * app (API_DESIGN Decision 10). Signed URLs must never be logged or persisted.
 */

export type SignedUrl = { url: string; expiresAt: Date };

export type CreateUploadUrlInput = {
  objectKey: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds: number;
};

export type CreateDownloadUrlInput = {
  objectKey: string;
  expiresInSeconds: number;
  /** Sets Content-Disposition: attachment with this filename. */
  downloadFilename?: string;
};

export type ObjectMetadata = { contentLength: number; contentType?: string; etag?: string };

export interface StorageService {
  createUploadUrl(input: CreateUploadUrlInput): Promise<SignedUrl>;
  createDownloadUrl(input: CreateDownloadUrlInput): Promise<SignedUrl>;
  headObject(objectKey: string): Promise<ObjectMetadata | null>;
  copyObject(input: {
    sourceKey: string;
    destinationKey: string;
    ifMatchEtag?: string;
  }): Promise<void>;
  deleteObject(objectKey: string): Promise<void>;
}
