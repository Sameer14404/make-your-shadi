import "server-only";

import { AppError } from "@/server/http/app-error";

import type { StorageService } from "./storage-service";

/**
 * Cloudflare R2 adapter, via the S3-compatible API (@aws-sdk/client-s3 and
 * @aws-sdk/s3-request-presigner). A stub until covers and gallery uploads
 * (steps 9–10). Not called anywhere yet.
 */
const notImplemented = (): never => {
  throw new AppError("INTERNAL_ERROR", "Object storage is not implemented yet");
};

export class R2StorageService implements StorageService {
  createUploadUrl = async () => notImplemented();
  createDownloadUrl = async () => notImplemented();
  headObject = async () => notImplemented();
  copyObject = async () => notImplemented();
  deleteObject = async () => notImplemented();
}
