import { z } from "zod";

import { objectIdSchema } from "@/lib/object-id";
import {
  FILE_SIZE_MESSAGE,
  FILE_TYPE_MESSAGE,
  FILENAME_MAX,
  MAX_PHOTO_BYTES,
  PHOTO_MIME_TYPES,
} from "@/modules/photos/schemas";

/**
 * The public wedding website (PRD 9.18–9.19, API_DESIGN §67–72, DECISIONS #42).
 * Shared by the server and the settings page, so nothing here is server-only.
 */

/** CLASSIC is the docs' "Classic Indian", shown as "Printed Card" (the Stitch design). */
export const WEBSITE_THEMES = ["CLASSIC", "ROYAL", "GARDEN"] as const;
export type WebsiteTheme = (typeof WEBSITE_THEMES)[number];

export const WEBSITE_THEME_LABELS: Record<WebsiteTheme, string> = {
  CLASSIC: "Printed Card",
  ROYAL: "Royal Rajasthani",
  GARDEN: "Garden Pastel",
};

export const WEBSITE_SECTIONS = ["countdown", "story", "events", "livestream", "photos"] as const;
export type WebsiteSectionKey = (typeof WEBSITE_SECTIONS)[number];

export const WEBSITE_SECTION_LABELS: Record<WebsiteSectionKey, string> = {
  countdown: "Countdown timer",
  story: "Our story collage",
  events: "Celebrations timeline",
  livestream: "Watch live YouTube frame",
  photos: "Photo memories grid",
};

export const MAX_WEBSITE_PHOTOS = 12;
export const WELCOME_MAX = 500;
export const SIGNED_BY_MAX = 120;
export const BLESSING_MAX = 80;
export const CAPTION_MAX = 80;
/** Shown until the couple changes or clears it. */
export const DEFAULT_BLESSING = "॥ श्री गणेशाय नमः ॥";

export const YOUTUBE_MESSAGE = "That doesn't look like a YouTube link.";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

/**
 * The video id of a YouTube watch, youtu.be, live, embed or shorts link, or
 * null for anything else. Only https/http YouTube hosts are accepted, so the
 * stored link can never point elsewhere.
 */
export function youtubeVideoId(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;
  let id: string | null = null;
  if (host.endsWith("youtu.be")) {
    id = url.pathname.split("/")[1] ?? null;
  } else if (url.pathname === "/watch") {
    id = url.searchParams.get("v");
  } else {
    const [, kind, value] = url.pathname.split("/");
    if (kind === "live" || kind === "embed" || kind === "shorts") id = value ?? null;
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** The one form we store: https://www.youtube.com/watch?v=<id>. */
export function canonicalYoutubeUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

/** Privacy-enhanced embed (no YouTube cookies until the visitor presses play). */
export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

const youtubeLinkSchema = z
  .string()
  .trim()
  .max(300, { error: YOUTUBE_MESSAGE })
  .refine((value) => youtubeVideoId(value) !== null, { error: YOUTUBE_MESSAGE })
  .transform((value) => canonicalYoutubeUrl(youtubeVideoId(value) as string));

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const livestreamSchema = z.strictObject({
  youtubeUrl: youtubeLinkSchema.nullable().optional(),
  isEnabled: z.boolean().optional(),
});
export type LivestreamInput = z.output<typeof livestreamSchema>;

export const updateWebsiteSchema = z
  .strictObject({
    theme: z.enum(WEBSITE_THEMES).optional(),
    isPublished: z.boolean().optional(),
    welcomeMessage: optionalText(WELCOME_MAX),
    signedBy: optionalText(SIGNED_BY_MAX),
    blessingLine: optionalText(BLESSING_MAX),
    sections: z
      .strictObject(
        Object.fromEntries(WEBSITE_SECTIONS.map((key) => [key, z.boolean().optional()])) as Record<
          WebsiteSectionKey,
          z.ZodOptional<z.ZodBoolean>
        >,
      )
      .optional(),
    /** Every photo, in the new order, with its caption. Must be the same set as now. */
    photos: z
      .array(
        z.strictObject({
          id: objectIdSchema,
          caption: z.string().trim().max(CAPTION_MAX).nullable().optional(),
        }),
      )
      .max(MAX_WEBSITE_PHOTOS)
      .optional(),
    /** null removes the cover photo. */
    cover: z.null().optional(),
    livestream: livestreamSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { error: "Nothing to update" });
export type UpdateWebsiteInput = z.output<typeof updateWebsiteSchema>;

export const WEBSITE_IMAGE_KINDS = ["cover", "photo"] as const;
export type WebsiteImageKind = (typeof WEBSITE_IMAGE_KINDS)[number];

export const websiteUploadRequestSchema = z.strictObject({
  kind: z.enum(WEBSITE_IMAGE_KINDS),
  filename: z.string().trim().min(1).max(FILENAME_MAX),
  mimeType: z.enum(PHOTO_MIME_TYPES, { error: FILE_TYPE_MESSAGE }),
  sizeBytes: z.number().int().positive().max(MAX_PHOTO_BYTES, { error: FILE_SIZE_MESSAGE }),
});
export type WebsiteUploadRequest = z.output<typeof websiteUploadRequestSchema>;

export const websitePhotoParamsSchema = z.strictObject({ photoId: objectIdSchema });

export const websiteSlugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9-]+$/);

// Views -------------------------------------------------------------------------------------

export type WebsiteImageView = {
  thumbUrl: string;
  viewUrl: string;
  width: number | null;
  height: number | null;
};

export type WebsitePhotoView = WebsiteImageView & { id: string; caption: string | null };

export type LivestreamView = {
  youtubeUrl: string | null;
  isEnabled: boolean;
  embedUrl: string | null;
};

export type WebsiteSettings = {
  slug: string;
  path: string;
  /** The full address to share. */
  url: string;
  theme: WebsiteTheme;
  isPublished: boolean;
  publishedAt: string | null;
  welcomeMessage: string | null;
  signedBy: string | null;
  blessingLine: string | null;
  sections: Record<WebsiteSectionKey, boolean>;
  cover: WebsiteImageView | null;
  photos: WebsitePhotoView[];
  livestream: LivestreamView;
};

export type PublicWebsiteEvent = {
  id: string;
  name: string;
  type: string | null;
  startsAt: string;
  endsAt: string | null;
  venueName: string | null;
  address: string | null;
  dressCode: string | null;
  description: string | null;
  mapsUrl: string | null;
};

/** Everything the public page shows; nothing else about the wedding (API_DESIGN §69). */
export type PublicWebsite = {
  slug: string;
  theme: WebsiteTheme;
  brideName: string;
  groomName: string;
  title: string | null;
  weddingDate: string;
  timeZone: string;
  city: string | null;
  place: string | null;
  blessingLine: string | null;
  welcomeMessage: string | null;
  signedBy: string | null;
  sections: Record<WebsiteSectionKey, boolean>;
  cover: WebsiteImageView | null;
  photos: WebsitePhotoView[];
  events: PublicWebsiteEvent[];
  livestream: {
    embedUrl: string;
    youtubeUrl: string;
    /** The wedding ceremony's start (the WEDDING event), if there is one. */
    startsAt: string | null;
  } | null;
};
