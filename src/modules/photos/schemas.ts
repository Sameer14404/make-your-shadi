import { z } from "zod";

import { objectIdSchema } from "@/lib/object-id";

/**
 * Photo gallery (PRD 9.20–9.23, API_DESIGN §73–84, DECISIONS #36–37).
 * Shared by the server and the browser, so nothing here is server-only.
 */

/** File types guests and members may upload, and the stored formats they become. */
export const PHOTO_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;
export type PhotoMimeType = (typeof PHOTO_MIME_TYPES)[number];
export const PHOTO_FORMATS = ["jpg", "png", "webp", "heic", "heif"] as const;

/** Cloudinary's free plan stores images up to 10 MB (DECISIONS #37). */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTOS_PER_BATCH = 50;
export const UPLOADER_NAME_MAX = 60;
export const FILENAME_MAX = 255;
export const PHOTO_PAGE_DEFAULT = 30;
export const PHOTO_PAGE_MAX = 60;
export const BULK_MAX = 100;

/** Album filter: every photo, "other" (no event, or a removed one), or an event id. */
export const ALL_ALBUM = "all";
export const OTHER_ALBUM = "other";
export const OTHER_ALBUM_LABEL = "Other memories";

export const UPLOADER_TYPES = ["MEMBER", "GUEST"] as const;
export type UploaderType = (typeof UPLOADER_TYPES)[number];
export const UPLOADER_FILTERS = ["everyone", "team", "guests"] as const;
export type UploaderFilter = (typeof UPLOADER_FILTERS)[number];

export const FILE_TYPE_MESSAGE = "Please choose a JPG, PNG, WebP or HEIC photo.";
export const FILE_SIZE_MESSAGE = "Each photo can be up to 10 MB.";

const albumSchema = z.union([z.literal(ALL_ALBUM), z.literal(OTHER_ALBUM), objectIdSchema]);

export const uploadRequestSchema = z.strictObject({
  filename: z.string().trim().min(1).max(FILENAME_MAX),
  mimeType: z.enum(PHOTO_MIME_TYPES, { error: FILE_TYPE_MESSAGE }),
  sizeBytes: z.number().int().positive().max(MAX_PHOTO_BYTES, { error: FILE_SIZE_MESSAGE }),
  /** The album; null or missing means "Other memories". */
  eventId: objectIdSchema.nullable().optional(),
  /** Guests only: who shared it (DECISIONS #36). Ignored for members. */
  uploaderName: z
    .string()
    .trim()
    .max(UPLOADER_NAME_MAX)
    .transform((value) => value || null)
    .nullable()
    .optional(),
});
export type UploadRequest = z.output<typeof uploadRequestSchema>;

/** Sent after the browser's upload: our ticket plus Cloudinary's signed answer. */
export const confirmUploadSchema = z.strictObject({
  uploadToken: z.string().min(20).max(2000),
  upload: z.object({
    public_id: z.string().min(1).max(300),
    version: z.union([z.string(), z.number()]).transform(String),
    signature: z.string().regex(/^[a-f0-9]{40}$/),
    format: z.string().toLowerCase(),
    width: z.number().int().positive().max(100_000),
    height: z.number().int().positive().max(100_000),
    bytes: z.number().int().positive(),
  }),
});
export type ConfirmUploadInput = z.output<typeof confirmUploadSchema>;

export const listPhotosQuerySchema = z.strictObject({
  album: albumSchema.default(ALL_ALBUM),
  uploader: z.enum(UPLOADER_FILTERS).default("everyone"),
  cursor: z
    .string()
    .max(200)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  limit: z.coerce.number().int().min(1).max(PHOTO_PAGE_MAX).default(PHOTO_PAGE_DEFAULT),
});
export type ListPhotosQuery = z.output<typeof listPhotosQuerySchema>;

/** Guests can't filter by who uploaded. */
export const publicPhotosQuerySchema = listPhotosQuerySchema.omit({ uploader: true });

export const bulkPhotosSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("delete"),
    photoIds: z
      .array(objectIdSchema)
      .min(1)
      .max(BULK_MAX)
      .transform((ids) => [...new Set(ids)]),
  }),
  z.strictObject({
    action: z.literal("move"),
    photoIds: z
      .array(objectIdSchema)
      .min(1)
      .max(BULK_MAX)
      .transform((ids) => [...new Set(ids)]),
    /** null moves them to "Other memories". */
    eventId: objectIdSchema.nullable(),
  }),
]);
export type BulkPhotosInput = z.output<typeof bulkPhotosSchema>;

export const gallerySettingsSchema = z
  .strictObject({
    isEnabled: z.boolean().optional(),
    guestUploadsEnabled: z.boolean().optional(),
  })
  .refine((value) => value.isEnabled !== undefined || value.guestUploadsEnabled !== undefined, {
    error: "Nothing to change.",
  });
export type GallerySettingsInput = z.output<typeof gallerySettingsSchema>;

export const galleryTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export type PhotoView = {
  id: string;
  eventId: string | null;
  /** Album name: the event, or "Other memories". */
  album: string;
  uploaderType: UploaderType;
  /** Member's name, or the guest's optional name; null for an anonymous guest. */
  uploaderName: string | null;
  width: number;
  height: number;
  createdAt: string;
  thumbUrl: string;
  viewUrl: string;
  downloadUrl: string;
};

export type AlbumView = { id: string; name: string; startsAt: string; count: number };
export type AlbumSummary = { total: number; other: number; events: AlbumView[] };

export type UploadTicket = {
  uploadUrl: string;
  fields: Record<string, string>;
  expiresAt: string;
  /** Proves the upload to the confirm call; opaque to the browser. */
  uploadToken: string;
};

export type GallerySettings = {
  isEnabled: boolean;
  guestUploadsEnabled: boolean;
  galleryUrl: string;
};

export type PublicGallery = {
  wedding: {
    brideName: string;
    groomName: string;
    weddingDate: string;
    city: string | null;
    timeZone: string;
  };
  guestUploadsEnabled: boolean;
  albums: AlbumSummary;
};
