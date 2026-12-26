import {
  FILE_SIZE_MESSAGE,
  FILE_TYPE_MESSAGE,
  MAX_PHOTO_BYTES,
  PHOTO_MIME_TYPES,
  type PhotoMimeType,
  type PhotoView,
  type UploadTicket,
} from "@/modules/photos/schemas";

/**
 * Browser-side photo uploads (DECISIONS #37): ask our server for a signed
 * ticket, post the file straight to Cloudinary with progress, then confirm it
 * with our server. Members and guests differ only in the endpoints.
 */

export type UploadEndpoints = { uploadUrl: string; confirmUrl: string };

export type UploadStatus = "waiting" | "uploading" | "done" | "failed";
export type UploadItem = {
  id: string;
  file: File;
  status: UploadStatus;
  /** 0–100 */
  progress: number;
  error?: string;
  photo?: PhotoView;
};

export const CONCURRENT_UPLOADS = 3;

const EXTENSION_TYPES: Record<string, PhotoMimeType> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

/** Phones sometimes leave HEIC files without a type; fall back to the extension. */
export function photoMimeType(file: File): PhotoMimeType | null {
  if ((PHOTO_MIME_TYPES as readonly string[]).includes(file.type))
    return file.type as PhotoMimeType;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_TYPES[extension] ?? null;
}

/** Why a file can't be uploaded, or null. */
export function fileProblem(file: File): string | null {
  if (!photoMimeType(file)) return FILE_TYPE_MESSAGE;
  if (file.size > MAX_PHOTO_BYTES) return FILE_SIZE_MESSAGE;
  if (file.size === 0) return "This file is empty.";
  return null;
}

export function newUploadItems(files: File[]): UploadItem[] {
  return files.map((file, index) => {
    const problem = fileProblem(file);
    return {
      id: `${Date.now()}-${index}-${file.name}`,
      file,
      status: problem ? "failed" : "waiting",
      progress: 0,
      ...(problem ? { error: problem } : {}),
    };
  });
}

export class UploadError extends Error {}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new UploadError("You seem to be offline. Please try again.");
  const json = (await response.json().catch(() => null)) as {
    data?: T;
    error?: { message?: string; details?: Record<string, string> };
  } | null;
  if (response.status === 429) {
    throw new UploadError(
      "You've shared a lot of photos! Please wait a little before adding more.",
    );
  }
  if (!response.ok || !json?.data) {
    const details = json?.error?.details ? Object.values(json.error.details)[0] : undefined;
    throw new UploadError(
      details ?? json?.error?.message ?? "Something went wrong. Please try again.",
    );
  }
  return json.data;
}

export type CloudinaryReceipt = {
  public_id: string;
  version: number;
  signature: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
};

/** Posts the file to Cloudinary with the signed fields, reporting progress. */
export function sendToStorage(
  ticket: UploadTicket,
  file: File,
  onProgress: (percent: number) => void,
): Promise<CloudinaryReceipt> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(ticket.fields)) form.append(key, value);
    form.append("file", file);
    const request = new XMLHttpRequest();
    request.open("POST", ticket.uploadUrl);
    request.responseType = "json";
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 95));
    };
    request.onerror = () =>
      reject(new UploadError("The upload was interrupted. Please try again."));
    request.onload = () => {
      const body = request.response as (CloudinaryReceipt & { error?: unknown }) | null;
      if (request.status >= 200 && request.status < 300 && body?.public_id) resolve(body);
      else reject(new UploadError("This photo couldn't be uploaded. Please try again."));
    };
    request.send(form);
  });
}

export async function uploadPhoto(
  file: File,
  endpoints: UploadEndpoints,
  options: { eventId: string | null; uploaderName?: string | null },
  onProgress: (percent: number) => void,
): Promise<PhotoView> {
  const mimeType = photoMimeType(file);
  if (!mimeType) throw new UploadError(FILE_TYPE_MESSAGE);
  const ticket = await postJson<UploadTicket>(endpoints.uploadUrl, {
    filename: file.name.slice(0, 255) || "photo",
    mimeType,
    sizeBytes: file.size,
    eventId: options.eventId,
    ...(options.uploaderName !== undefined ? { uploaderName: options.uploaderName } : {}),
  });
  const receipt = await sendToStorage(ticket, file, onProgress);
  const photo = await postJson<PhotoView>(endpoints.confirmUrl, {
    uploadToken: ticket.uploadToken,
    upload: {
      public_id: receipt.public_id,
      version: receipt.version,
      signature: receipt.signature,
      format: receipt.format,
      width: receipt.width,
      height: receipt.height,
      bytes: receipt.bytes,
    },
  });
  onProgress(100);
  return photo;
}

/**
 * Uploads the waiting items a few at a time. `update` receives each change;
 * the promise settles when every item is done or failed.
 */
export async function runUploads(
  items: UploadItem[],
  endpoints: UploadEndpoints,
  options: { eventId: string | null; uploaderName?: string | null },
  update: (id: string, change: Partial<UploadItem>) => void,
): Promise<void> {
  const queue = items.filter((item) => item.status === "waiting");
  async function worker() {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const id = item.id;
      update(id, { status: "uploading", progress: 1, error: undefined });
      try {
        const photo = await uploadPhoto(item.file, endpoints, options, (progress) =>
          update(id, { progress }),
        );
        update(id, { status: "done", progress: 100, photo });
      } catch (error) {
        update(id, {
          status: "failed",
          error: error instanceof UploadError ? error.message : "This photo couldn't be uploaded.",
        });
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENT_UPLOADS }, worker));
}

/** "2.4 MB" */
export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "13 Feb" for an upload time in the wedding's zone. */
export function shortDay(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(
    new Date(iso),
  );
}

/** "Rohan M." for tight captions; "a guest" when the guest gave no name. */
export function shortName(name: string | null): string {
  if (!name) return "a guest";
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.pop();
  return last ? `${first} ${last[0]}.` : first;
}

/** Fetches the next page of photos from either the members' or the public API. */
export async function fetchPhotos(
  url: string,
): Promise<{ data: PhotoView[]; pagination: { nextCursor: string | null } }> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`photos ${response.status}`);
  return response.json();
}
