import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import { listWeddingEvents } from "@/modules/events/repository";
import {
  FILE_SIZE_MESSAGE,
  FILE_TYPE_MESSAGE,
  MAX_PHOTO_BYTES,
  PHOTO_FORMATS,
  type ConfirmUploadInput,
} from "@/modules/photos/schemas";
import type { WeddingDocument, WebsiteImage } from "@/modules/weddings/model";
import { updateWeddingFields } from "@/modules/weddings/repository";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { getServerEnv } from "@/config/env";
import { AppError } from "@/server/http/app-error";
import { enforceRateLimits, type RateLimitRule } from "@/server/rate-limit/rate-limiter";
import { getPhotoStorage } from "@/server/storage";
import { UPLOAD_SIGNATURE_SECONDS } from "@/server/storage/cloudinary-adapter";

import {
  findWeddingBySlug,
  pullWebsitePhoto,
  pushWebsitePhoto,
  replaceWebsiteCover,
  setWebsitePhotosIfSame,
} from "./repository";
import {
  DEFAULT_BLESSING,
  MAX_WEBSITE_PHOTOS,
  WEBSITE_SECTIONS,
  WEBSITE_THEMES,
  youtubeEmbedUrl,
  youtubeVideoId,
  type LivestreamInput,
  type LivestreamView,
  type PublicWebsite,
  type UpdateWebsiteInput,
  type WebsiteImageKind,
  type WebsiteImageView,
  type WebsitePhotoView,
  type WebsiteSectionKey,
  type WebsiteSettings,
  type WebsiteTheme,
  type WebsiteUploadRequest,
} from "./schemas";

/**
 * The public wedding website (PRD 9.18–9.19, API_DESIGN §67–72, DECISIONS #42).
 * Any member (Admin or Manager) may edit and publish it; the wedding always
 * comes from the caller's membership.
 */

export const PHOTOS_FULL_MESSAGE = `Your website can show up to ${MAX_WEBSITE_PHOTOS} photos. Remove one to add another.`;
export const WEBSITE_NOT_FOUND = "This wedding website isn't available.";

/** Uploads for the website, per wedding (each one is a Cloudinary upload). */
export const WEBSITE_UPLOAD_LIMIT: RateLimitRule = {
  scope: "website:upload",
  limit: 60,
  windowSeconds: 60 * 60,
};

/** Public page views per visitor IP (same allowance as invitation views). */
export const WEBSITE_VIEW_PER_IP: RateLimitRule = {
  scope: "website:view:ip",
  limit: 120,
  windowSeconds: 60,
};

async function currentWedding(user: PublicUser) {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return current.wedding;
}

function invalid(field: string, message: string) {
  return new AppError("VALIDATION_ERROR", message, { details: { [field]: message } });
}

// Views ----------------------------------------------------------------------------------------

function themeOf(wedding: WeddingDocument): WebsiteTheme {
  const theme = wedding.website.theme as WebsiteTheme;
  return WEBSITE_THEMES.includes(theme) ? theme : "CLASSIC";
}

function sectionsOf(wedding: WeddingDocument): Record<WebsiteSectionKey, boolean> {
  const saved = wedding.website.sections ?? {};
  return Object.fromEntries(WEBSITE_SECTIONS.map((key) => [key, saved[key] !== false])) as Record<
    WebsiteSectionKey,
    boolean
  >;
}

/** Never set: the default blessing. Cleared: none. */
function blessingOf(wedding: WeddingDocument): string | null {
  const line = wedding.website.blessingLine;
  return line === undefined ? DEFAULT_BLESSING : line || null;
}

function imageView(image: WebsiteImage): WebsiteImageView {
  const storage = getPhotoStorage();
  const ref = { objectKey: image.objectKey, format: image.format };
  return {
    thumbUrl: storage.imageUrl({ ...ref, variant: "thumb" }),
    viewUrl: storage.imageUrl({ ...ref, variant: "view" }),
    width: image.width ?? null,
    height: image.height ?? null,
  };
}

function photoViews(wedding: WeddingDocument): WebsitePhotoView[] {
  return (wedding.website.photos ?? []).map((photo) => ({
    id: photo._id.toString(),
    caption: photo.caption || null,
    ...imageView(photo),
  }));
}

function livestreamView(wedding: WeddingDocument): LivestreamView {
  const url = wedding.livestream.youtubeUrl ?? null;
  const id = url ? youtubeVideoId(url) : null;
  return {
    youtubeUrl: url,
    isEnabled: wedding.livestream.isEnabled,
    embedUrl: id ? youtubeEmbedUrl(id) : null,
  };
}

export function toWebsiteSettings(wedding: WeddingDocument): WebsiteSettings {
  return {
    slug: wedding.website.slug,
    path: `/w/${wedding.website.slug}`,
    url: new URL(`/w/${wedding.website.slug}`, getServerEnv().NEXT_PUBLIC_APP_URL).toString(),
    theme: themeOf(wedding),
    isPublished: wedding.website.isPublished,
    publishedAt: wedding.website.publishedAt?.toISOString() ?? null,
    welcomeMessage: wedding.website.welcomeMessage || null,
    signedBy: wedding.website.signedBy || null,
    blessingLine: blessingOf(wedding),
    sections: sectionsOf(wedding),
    cover: wedding.website.cover ? imageView(wedding.website.cover) : null,
    photos: photoViews(wedding),
    livestream: livestreamView(wedding),
  };
}

/** A Google Maps search for the venue: no API call, nothing to pay for. */
function mapsSearchUrl(venueName?: string, address?: string): string | null {
  const query = [venueName, address].filter(Boolean).join(", ");
  return query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    : null;
}

/** What the public page shows, for a published site or the couple's own preview. */
export async function buildPublicWebsite(wedding: WeddingDocument): Promise<PublicWebsite> {
  const sections = sectionsOf(wedding);
  const allEvents = await listWeddingEvents(wedding._id);
  const events = sections.events ? allEvents : [];
  const ceremony = allEvents.find((event) => event.type === "WEDDING");
  const stream = livestreamView(wedding);
  return {
    slug: wedding.website.slug,
    theme: themeOf(wedding),
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    title: wedding.title || null,
    weddingDate: wedding.weddingDate,
    timeZone: wedding.timeZone,
    city: wedding.location.city || null,
    place:
      [wedding.location.city, wedding.location.state].filter(Boolean).join(", ") ||
      wedding.location.formattedAddress ||
      null,
    blessingLine: blessingOf(wedding),
    welcomeMessage: wedding.website.welcomeMessage || null,
    signedBy: wedding.website.signedBy || null,
    sections,
    cover: wedding.website.cover ? imageView(wedding.website.cover) : null,
    photos: sections.story || sections.photos ? photoViews(wedding) : [],
    events: events.map((event) => ({
      id: event._id.toString(),
      name: event.name,
      type: event.type ?? null,
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt?.toISOString() ?? null,
      venueName: event.venueName || null,
      address: event.address || null,
      dressCode: event.dressCode || null,
      description: event.description || null,
      mapsUrl: mapsSearchUrl(event.venueName, event.address),
    })),
    livestream:
      sections.livestream && stream.isEnabled && stream.embedUrl && stream.youtubeUrl
        ? {
            embedUrl: stream.embedUrl,
            youtubeUrl: stream.youtubeUrl,
            startsAt: ceremony?.startsAt.toISOString() ?? null,
          }
        : null,
  };
}

// Members ------------------------------------------------------------------------------------

export async function getWebsiteSettings(user: PublicUser): Promise<WebsiteSettings> {
  return toWebsiteSettings(await currentWedding(user));
}

export async function getWebsitePreview(user: PublicUser): Promise<PublicWebsite> {
  return buildPublicWebsite(await currentWedding(user));
}

function livestreamFields(input: LivestreamInput, set: Record<string, unknown>, unset: string[]) {
  if (input.youtubeUrl === null) {
    unset.push("livestream.youtubeUrl");
    set["livestream.isEnabled"] = false;
  } else if (input.youtubeUrl !== undefined) {
    set["livestream.youtubeUrl"] = input.youtubeUrl;
  }
  if (input.isEnabled !== undefined && input.youtubeUrl !== null) {
    set["livestream.isEnabled"] = input.isEnabled;
  }
}

export async function updateWebsite(
  user: PublicUser,
  input: UpdateWebsiteInput,
): Promise<WebsiteSettings> {
  const wedding = await currentWedding(user);
  const set: Record<string, unknown> = {};
  const unset: string[] = [];

  if (input.theme !== undefined) set["website.theme"] = input.theme;
  for (const field of ["welcomeMessage", "signedBy"] as const) {
    const value = input[field];
    if (value === null || value === "") unset.push(`website.${field}`);
    else if (value !== undefined) set[`website.${field}`] = value;
  }
  // An empty blessing is kept as "" so it stays hidden rather than going back to the default.
  if (input.blessingLine !== undefined) set["website.blessingLine"] = input.blessingLine ?? "";
  if (input.sections) {
    for (const [key, value] of Object.entries(input.sections)) {
      if (value !== undefined) set[`website.sections.${key}`] = value;
    }
  }
  if (input.isPublished !== undefined) {
    set["website.isPublished"] = input.isPublished;
    if (input.isPublished && !wedding.website.isPublished) set["website.publishedAt"] = new Date();
  }
  if (input.livestream) {
    const enabling =
      input.livestream.isEnabled === true &&
      input.livestream.youtubeUrl !== null &&
      !(input.livestream.youtubeUrl ?? wedding.livestream.youtubeUrl);
    if (enabling) {
      throw invalid(
        "livestream.youtubeUrl",
        "Add a YouTube link before turning on the live stream.",
      );
    }
    livestreamFields(input.livestream, set, unset);
  }
  const oldCover = input.cover === null ? wedding.website.cover : undefined;
  if (input.cover === null) unset.push("website.cover");

  if (input.photos) {
    const current = wedding.website.photos ?? [];
    const byId = new Map(current.map((photo) => [photo._id.toString(), photo]));
    const ids = input.photos.map((photo) => photo.id);
    if (
      ids.length !== current.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !byId.has(id))
    ) {
      throw new AppError("CONFLICT", "Your photos changed meanwhile. Please reload and try again.");
    }
    const reordered = input.photos.map(({ id, caption }) => {
      const photo = byId.get(id)!;
      const next = {
        ...photo,
        caption: caption === undefined ? photo.caption : caption || undefined,
      };
      if (!next.caption) delete next.caption;
      return next;
    });
    const saved = await setWebsitePhotosIfSame(
      wedding._id,
      current.map((photo) => photo._id),
      reordered,
    );
    if (!saved) {
      throw new AppError("CONFLICT", "Your photos changed meanwhile. Please reload and try again.");
    }
  }

  const updated =
    Object.keys(set).length > 0 || unset.length > 0
      ? await updateWeddingFields(wedding._id, set, unset)
      : await currentWedding(user);
  if (!updated) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  if (oldCover) await removeImage(oldCover.objectKey);
  return toWebsiteSettings(updated);
}

export async function getLivestream(user: PublicUser): Promise<LivestreamView> {
  return livestreamView(await currentWedding(user));
}

export async function updateLivestream(user: PublicUser, input: LivestreamInput) {
  return (await updateWebsite(user, { livestream: input })).livestream;
}

// Images -------------------------------------------------------------------------------------

type Ticket = {
  /** weddingId */ w: string;
  /** objectKey */ k: string;
  /** cover or photo */ c: WebsiteImageKind;
  /** expiry, epoch seconds */ x: number;
};

function ticketMac(body: string): Buffer {
  return createHmac("sha256", getServerEnv().AUTH_TOKEN_PEPPER)
    .update(`website-upload:${body}`)
    .digest();
}

function signTicket(ticket: Ticket): string {
  const body = Buffer.from(JSON.stringify(ticket)).toString("base64url");
  return `${body}.${ticketMac(body).toString("base64url")}`;
}

function readTicket(token: string, weddingId: Types.ObjectId): Ticket {
  const [body, mac] = token.split(".");
  const expected = body ? ticketMac(body) : Buffer.alloc(0);
  const given = Buffer.from(mac ?? "", "base64url");
  if (!body || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new AppError("UPLOAD_ERROR", "This upload couldn't be confirmed. Please try again.");
  }
  const ticket = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Ticket;
  if (ticket.w !== weddingId.toString()) throw new AppError("NOT_FOUND", "Upload not found");
  if (ticket.x * 1000 < Date.now()) {
    throw new AppError("UPLOAD_ERROR", "This upload took too long. Please try again.");
  }
  return ticket;
}

async function removeImage(objectKey: string) {
  try {
    await getPhotoStorage().deleteImage(objectKey);
  } catch {
    // The image stays in storage; the website no longer shows it.
  }
}

export async function requestWebsiteUpload(user: PublicUser, input: WebsiteUploadRequest) {
  const wedding = await currentWedding(user);
  if (input.kind === "photo" && (wedding.website.photos?.length ?? 0) >= MAX_WEBSITE_PHOTOS) {
    throw new AppError("WEBSITE_PHOTOS_FULL", PHOTOS_FULL_MESSAGE, { status: 409 });
  }
  await enforceRateLimits([[WEBSITE_UPLOAD_LIMIT, wedding._id.toString()]]);
  const objectKey = `weddings/${wedding._id.toString()}/website/${randomBytes(16).toString("hex")}`;
  const signed = getPhotoStorage().signUpload({ objectKey, formats: PHOTO_FORMATS });
  return {
    uploadUrl: signed.uploadUrl,
    fields: signed.fields,
    expiresAt: signed.expiresAt.toISOString(),
    uploadToken: signTicket({
      w: wedding._id.toString(),
      k: objectKey,
      c: input.kind,
      x: Math.floor(Date.now() / 1000) + UPLOAD_SIGNATURE_SECONDS,
    }),
  };
}

export async function confirmWebsiteUpload(
  user: PublicUser,
  input: ConfirmUploadInput,
): Promise<WebsiteSettings> {
  const wedding = await currentWedding(user);
  const ticket = readTicket(input.uploadToken, wedding._id);
  const { upload } = input;
  const storage = getPhotoStorage();
  if (
    upload.public_id !== ticket.k ||
    !storage.verifyUpload({
      objectKey: upload.public_id,
      version: upload.version,
      signature: upload.signature,
    })
  ) {
    throw new AppError("UPLOAD_ERROR", "This upload couldn't be confirmed. Please try again.");
  }
  if (!(PHOTO_FORMATS as readonly string[]).includes(upload.format)) {
    await removeImage(ticket.k);
    throw invalid("file", FILE_TYPE_MESSAGE);
  }
  if (upload.bytes > MAX_PHOTO_BYTES) {
    await removeImage(ticket.k);
    throw invalid("file", FILE_SIZE_MESSAGE);
  }

  const image: WebsiteImage = {
    objectKey: ticket.k,
    format: upload.format,
    width: upload.width,
    height: upload.height,
  };
  const alreadyThere =
    wedding.website.cover?.objectKey === ticket.k ||
    (wedding.website.photos ?? []).some((photo) => photo.objectKey === ticket.k);
  if (alreadyThere) return toWebsiteSettings(wedding);

  if (ticket.c === "cover") {
    const before = await replaceWebsiteCover(wedding._id, image);
    if (!before) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
    if (before.website.cover) await removeImage(before.website.cover.objectKey);
  } else {
    const after = await pushWebsitePhoto(wedding._id, image);
    if (!after) {
      await removeImage(ticket.k);
      throw new AppError("WEBSITE_PHOTOS_FULL", PHOTOS_FULL_MESSAGE, { status: 409 });
    }
  }
  return toWebsiteSettings(await currentWedding(user));
}

export async function deleteWebsitePhoto(user: PublicUser, id: string): Promise<WebsiteSettings> {
  const wedding = await currentWedding(user);
  const photoId = new Types.ObjectId(id);
  const before = await pullWebsitePhoto(wedding._id, photoId);
  if (!before) throw new AppError("NOT_FOUND", "Photo not found");
  const removed = before.website.photos?.find((photo) => photo._id.equals(photoId));
  if (removed) await removeImage(removed.objectKey);
  return toWebsiteSettings(await currentWedding(user));
}

// Public ---------------------------------------------------------------------------------------

/** A published website by its address; unknown and unpublished are the same 404. */
export async function getPublicWebsite(slug: string): Promise<PublicWebsite> {
  const wedding = await findWeddingBySlug(slug);
  if (!wedding || !wedding.website.isPublished) {
    throw new AppError("NOT_FOUND", WEBSITE_NOT_FOUND);
  }
  return buildPublicWebsite(wedding);
}
