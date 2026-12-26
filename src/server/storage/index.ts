import "server-only";

import { CloudinaryPhotoStorage } from "./cloudinary-adapter";
import type { PhotoStorage } from "./storage-service";

export type { ImageVariant, PhotoStorage, SignedUpload, UploadReceipt } from "./storage-service";

let storage: PhotoStorage | undefined;

/** The app's photo storage. Tests replace this module with a fake. */
export function getPhotoStorage(): PhotoStorage {
  storage ??= new CloudinaryPhotoStorage();
  return storage;
}
