import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import type { EventDocument } from "@/modules/events/model";
import { findWeddingEvent, listWeddingEvents } from "@/modules/events/repository";
import type { WeddingDocument } from "@/modules/weddings/model";
import { findWeddingByGalleryToken, updateWeddingFields } from "@/modules/weddings/repository";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { getServerEnv } from "@/config/env";
import { AppError } from "@/server/http/app-error";
import { enforceRateLimits, type RateLimitRule } from "@/server/rate-limit/rate-limiter";
import { getPhotoStorage } from "@/server/storage";
import { UPLOAD_SIGNATURE_SECONDS } from "@/server/storage/cloudinary-adapter";

import type { PhotoDocument } from "./model";
import {
  countPhotosByEvent,
  deleteWeddingPhotos,
  findPhotoByObjectKey,
  findWeddingPhotos,
  insertPhoto,
  listWeddingPhotos,
  moveWeddingPhotos,
  type PhotoCursor,
  type PhotoFilter,
} from "./repository";
import {
  ALL_ALBUM,
  FILE_SIZE_MESSAGE,
  FILE_TYPE_MESSAGE,
  MAX_PHOTO_BYTES,
  OTHER_ALBUM,
  OTHER_ALBUM_LABEL,
  PHOTO_FORMATS,
  galleryTokenSchema,
  type AlbumSummary,
  type BulkPhotosInput,
  type ConfirmUploadInput,
  type GallerySettings,
  type GallerySettingsInput,
  type ListPhotosQuery,
  type PhotoView,
  type PublicGallery,
  type UploadRequest,
  type UploadTicket,
  type UploaderType,
} from "./schemas";

/**
 * The wedding photo gallery (PRD 9.20–9.23, API_DESIGN §73–84, DECISIONS
 * #36–37). Admins and Managers have the same rights. The wedding always comes
 * from the membership or the gallery token, never from the client; another
 * wedding's photo or album is a 404.
 */

export const GALLERY_UNAVAILABLE = "This gallery link isn't valid.";
export const UPLOADS_PAUSED = "The couple has paused photo uploads.";
export const EVENT_UNAVAILABLE =
  "That celebration isn't available any more. Please choose another.";

/** Guest gallery limits (DECISIONS #37). A 50-photo batch makes 100 upload calls. */
export const GALLERY_RATE_LIMITS = {
  viewPerIp: { scope: "gallery-view:ip", limit: 240, windowSeconds: 60 },
  uploadPerIp: { scope: "gallery-upload:ip", limit: 400, windowSeconds: 60 * 60 },
  uploadPerWedding: { scope: "gallery-upload:wedding", limit: 4000, windowSeconds: 60 * 60 },
} satisfies Record<string, RateLimitRule>;

type Uploader = {
  type: UploaderType;
  membershipId: string | null;
  name: string | null;
};

type MemberContext = { wedding: WeddingDocument; weddingId: Types.ObjectId; uploader: Uploader };

async function memberContext(user: PublicUser): Promise<MemberContext> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return {
    wedding: current.wedding,
    weddingId: new Types.ObjectId(current.wedding._id),
    uploader: { type: "MEMBER", membershipId: current.membershipId, name: user.name },
  };
}

/** The wedding behind an open gallery link; anything else looks the same: 404. */
async function galleryWedding(token: string): Promise<WeddingDocument> {
  const parsed = galleryTokenSchema.safeParse(token);
  const wedding = parsed.success ? await findWeddingByGalleryToken(parsed.data) : null;
  if (!wedding || !wedding.gallery.isEnabled) {
    throw new AppError("NOT_FOUND", GALLERY_UNAVAILABLE);
  }
  return wedding;
}

const invalid = (field: string, message: string) =>
  new AppError("VALIDATION_ERROR", message, { details: { [field]: message } });

/** The stable gallery link (and QR code target) built from the configured origin. */
export function galleryUrl(token: string): string {
  return new URL(`/gallery/${token}`, getServerEnv().NEXT_PUBLIC_APP_URL).toString();
}

// Photos as the browser sees them -----------------------------------------------------------

function toPhotoView(photo: PhotoDocument, events: Map<string, EventDocument>): PhotoView {
  const storage = getPhotoStorage();
  const event = photo.eventId ? events.get(photo.eventId.toString()) : undefined;
  const active = event && !event.archivedAt ? event : undefined;
  const image = { objectKey: photo.objectKey, format: photo.format };
  return {
    id: photo._id.toString(),
    eventId: active ? active._id.toString() : null,
    album: active ? active.name : OTHER_ALBUM_LABEL,
    uploaderType: photo.uploaderType,
    uploaderName: photo.uploaderName ?? null,
    width: photo.width,
    height: photo.height,
    createdAt: photo.createdAt.toISOString(),
    thumbUrl: storage.imageUrl({ ...image, variant: "thumb" }),
    viewUrl: storage.imageUrl({ ...image, variant: "view" }),
    downloadUrl: storage.imageUrl({
      ...image,
      variant: "download",
      downloadName: `${active?.name ?? "wedding"}-${photo._id.toString().slice(-6)}`,
    }),
  };
}

function encodeCursor(photo: PhotoDocument): string {
  return Buffer.from(`${photo.createdAt.toISOString()}|${photo._id.toString()}`).toString(
    "base64url",
  );
}

function decodeCursor(cursor: string | undefined): PhotoCursor | undefined {
  if (!cursor) return undefined;
  const [iso, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  const createdAt = new Date(iso ?? "");
  if (Number.isNaN(createdAt.getTime()) || !id || !Types.ObjectId.isValid(id) || id.length !== 24) {
    throw invalid("cursor", "Invalid cursor");
  }
  return { createdAt, id: new Types.ObjectId(id) };
}

function albumFilter(album: string, activeEvents: EventDocument[]): PhotoFilter["album"] {
  if (album === ALL_ALBUM) return { kind: "all" };
  if (album === OTHER_ALBUM) {
    return { kind: "other", activeEventIds: activeEvents.map((event) => event._id) };
  }
  const event = activeEvents.find((item) => item._id.toString() === album);
  if (!event) throw new AppError("NOT_FOUND", "Album not found");
  return { kind: "event", eventId: event._id };
}

async function listFor(
  weddingId: Types.ObjectId,
  query: ListPhotosQuery,
): Promise<{ data: PhotoView[]; nextCursor: string | null }> {
  const activeEvents = await listWeddingEvents(weddingId);
  const filter: PhotoFilter = {
    album: albumFilter(query.album, activeEvents),
    uploader: query.uploader,
  };
  const photos = await listWeddingPhotos(weddingId, filter, {
    cursor: decodeCursor(query.cursor),
    limit: query.limit + 1,
  });
  const page = photos.slice(0, query.limit);
  const events = new Map(activeEvents.map((event) => [event._id.toString(), event]));
  return {
    data: page.map((photo) => toPhotoView(photo, events)),
    nextCursor: photos.length > query.limit ? encodeCursor(page[page.length - 1]) : null,
  };
}

async function albumsFor(weddingId: Types.ObjectId): Promise<AlbumSummary> {
  const [activeEvents, counts] = await Promise.all([
    listWeddingEvents(weddingId),
    countPhotosByEvent(weddingId),
  ]);
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const events = activeEvents.map((event) => ({
    id: event._id.toString(),
    name: event.name,
    startsAt: event.startsAt.toISOString(),
    count: counts.get(event._id.toString()) ?? 0,
  }));
  return { total, other: total - events.reduce((sum, event) => sum + event.count, 0), events };
}

// Members ----------------------------------------------------------------------------------

export async function listPhotos(user: PublicUser, query: ListPhotosQuery) {
  const { weddingId } = await memberContext(user);
  return listFor(weddingId, query);
}

export async function getAlbums(user: PublicUser): Promise<AlbumSummary> {
  const { weddingId } = await memberContext(user);
  return albumsFor(weddingId);
}

export async function getGallerySettings(user: PublicUser): Promise<GallerySettings> {
  const { wedding } = await memberContext(user);
  return settingsOf(wedding);
}

function settingsOf(wedding: WeddingDocument): GallerySettings {
  return {
    isEnabled: wedding.gallery.isEnabled,
    guestUploadsEnabled: wedding.gallery.guestUploadsEnabled,
    galleryUrl: galleryUrl(wedding.gallery.token),
  };
}

export async function updateGallerySettings(
  user: PublicUser,
  input: GallerySettingsInput,
): Promise<GallerySettings> {
  const { weddingId } = await memberContext(user);
  const set: Record<string, boolean> = {};
  if (input.isEnabled !== undefined) set["gallery.isEnabled"] = input.isEnabled;
  if (input.guestUploadsEnabled !== undefined) {
    set["gallery.guestUploadsEnabled"] = input.guestUploadsEnabled;
  }
  const updated = await updateWeddingFields(weddingId, set, []);
  if (!updated) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return settingsOf(updated);
}

export async function requestUpload(user: PublicUser, input: UploadRequest) {
  const { weddingId, uploader } = await memberContext(user);
  return issueTicket(weddingId, input, uploader);
}

export async function confirmUpload(user: PublicUser, input: ConfirmUploadInput) {
  const { weddingId } = await memberContext(user);
  return savePhoto(weddingId, input);
}

/** Deletes or moves up to 100 photos of the caller's wedding at once. */
export async function bulkPhotos(user: PublicUser, input: BulkPhotosInput) {
  const { weddingId } = await memberContext(user);
  const ids = input.photoIds.map((id) => new Types.ObjectId(id));
  const photos = await findWeddingPhotos(weddingId, ids);
  if (photos.length === 0) throw new AppError("NOT_FOUND", "Photo not found");
  const found = photos.map((photo) => photo._id);

  if (input.action === "move") {
    let eventId: Types.ObjectId | null = null;
    if (input.eventId) {
      const event = await findWeddingEvent(new Types.ObjectId(input.eventId), weddingId);
      if (!event || event.archivedAt) throw invalid("eventId", EVENT_UNAVAILABLE);
      eventId = event._id;
    }
    return { count: await moveWeddingPhotos(weddingId, found, eventId) };
  }

  // Remove the images first (10 at a time): a photo whose image is gone must
  // not stay listed, and one that couldn't be removed stays for a retry.
  const storage = getPhotoStorage();
  const removed: Types.ObjectId[] = [];
  let failure: unknown;
  for (let start = 0; start < photos.length; start += 10) {
    const chunk = photos.slice(start, start + 10);
    const results = await Promise.allSettled(
      chunk.map((photo) => storage.deleteImage(photo.objectKey)),
    );
    results.forEach((result, index) => {
      if (result.status === "fulfilled") removed.push(chunk[index]._id);
      else failure ??= result.reason;
    });
  }
  const count = removed.length ? await deleteWeddingPhotos(weddingId, removed) : 0;
  if (failure) throw failure;
  return { count };
}

export async function deletePhoto(user: PublicUser, photoId: string) {
  return bulkPhotos(user, { action: "delete", photoIds: [photoId] });
}

// Guests (gallery link or QR code) ---------------------------------------------------------

export async function getPublicGallery(token: string, ip: string): Promise<PublicGallery> {
  await enforceRateLimits([[GALLERY_RATE_LIMITS.viewPerIp, ip]]);
  const wedding = await galleryWedding(token);
  return {
    wedding: {
      brideName: wedding.brideName,
      groomName: wedding.groomName,
      weddingDate: wedding.weddingDate,
      city: wedding.location.city ?? null,
      timeZone: wedding.timeZone,
    },
    guestUploadsEnabled: wedding.gallery.guestUploadsEnabled,
    albums: await albumsFor(wedding._id),
  };
}

export async function listPublicPhotos(
  token: string,
  query: Omit<ListPhotosQuery, "uploader">,
  ip: string,
) {
  await enforceRateLimits([[GALLERY_RATE_LIMITS.viewPerIp, ip]]);
  const wedding = await galleryWedding(token);
  return listFor(wedding._id, { ...query, uploader: "everyone" });
}

async function openForGuestUploads(token: string, ip: string): Promise<WeddingDocument> {
  const wedding = await galleryWedding(token);
  if (!wedding.gallery.guestUploadsEnabled) throw new AppError("FORBIDDEN", UPLOADS_PAUSED);
  await enforceRateLimits([
    [GALLERY_RATE_LIMITS.uploadPerIp, ip],
    [GALLERY_RATE_LIMITS.uploadPerWedding, wedding._id.toString()],
  ]);
  return wedding;
}

export async function requestGuestUpload(token: string, input: UploadRequest, ip: string) {
  const wedding = await openForGuestUploads(token, ip);
  return issueTicket(wedding._id, input, {
    type: "GUEST",
    membershipId: null,
    name: input.uploaderName ?? null,
  });
}

export async function confirmGuestUpload(token: string, input: ConfirmUploadInput, ip: string) {
  const wedding = await openForGuestUploads(token, ip).catch(async (error: unknown) => {
    // The file is already in storage: don't leave it there, unlisted, when the
    // upload is refused (gallery closed, uploads paused, rate limited).
    await discardRefusedUpload(input);
    throw error;
  });
  return savePhoto(wedding._id, input);
}

/** Best effort: removes a genuinely uploaded, never-saved file. */
async function discardRefusedUpload(input: ConfirmUploadInput): Promise<void> {
  try {
    const ticket = verifyTicket(input.uploadToken);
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
      return;
    }
    if (await findPhotoByObjectKey(new Types.ObjectId(ticket.w), ticket.k)) return;
    await storage.deleteImage(ticket.k);
  } catch {
    // Nothing to clean up, or storage is down; the refusal still stands.
  }
}

// Upload tickets ----------------------------------------------------------------------------

type TicketPayload = {
  /** weddingId */ w: string;
  /** objectKey */ k: string;
  /** eventId */ e: string | null;
  /** original filename */ f: string;
  /** uploader type */ t: UploaderType;
  /** membershipId */ m: string | null;
  /** uploader name */ n: string | null;
  /** expiry, epoch seconds */ x: number;
};

function ticketMac(payload: string): Buffer {
  return createHmac("sha256", getServerEnv().AUTH_TOKEN_PEPPER)
    .update(`photo-upload:${payload}`)
    .digest();
}

function signTicket(payload: TicketPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${ticketMac(body).toString("base64url")}`;
}

/** The ticket's contents, if we signed it. */
function verifyTicket(token: string): TicketPayload {
  const [body, mac] = token.split(".");
  const expected = body ? ticketMac(body) : Buffer.alloc(0);
  const given = Buffer.from(mac ?? "", "base64url");
  if (!body || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new AppError("UPLOAD_ERROR", "This upload couldn't be confirmed. Please try again.");
  }
  return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TicketPayload;
}

function readTicket(token: string, weddingId: Types.ObjectId): TicketPayload {
  const payload = verifyTicket(token);
  // A ticket from another wedding is treated as if it didn't exist.
  if (payload.w !== weddingId.toString()) throw new AppError("NOT_FOUND", "Upload not found");
  if (payload.x * 1000 < Date.now()) {
    throw new AppError("UPLOAD_ERROR", "This upload took too long. Please try again.");
  }
  return payload;
}

async function issueTicket(
  weddingId: Types.ObjectId,
  input: UploadRequest,
  uploader: Uploader,
): Promise<UploadTicket> {
  let eventId: string | null = null;
  if (input.eventId) {
    const event = await findWeddingEvent(new Types.ObjectId(input.eventId), weddingId);
    if (!event || event.archivedAt) throw invalid("eventId", EVENT_UNAVAILABLE);
    eventId = event._id.toString();
  }
  const objectKey = `weddings/${weddingId.toString()}/photos/${randomBytes(16).toString("hex")}`;
  const signed = getPhotoStorage().signUpload({ objectKey, formats: PHOTO_FORMATS });
  const uploadToken = signTicket({
    w: weddingId.toString(),
    k: objectKey,
    e: eventId,
    f: input.filename,
    t: uploader.type,
    m: uploader.membershipId,
    n: uploader.name,
    x: Math.floor(Date.now() / 1000) + UPLOAD_SIGNATURE_SECONDS,
  });
  return {
    uploadUrl: signed.uploadUrl,
    fields: signed.fields,
    expiresAt: signed.expiresAt.toISOString(),
    uploadToken,
  };
}

async function savePhoto(weddingId: Types.ObjectId, input: ConfirmUploadInput): Promise<PhotoView> {
  const ticket = readTicket(input.uploadToken, weddingId);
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

  const existing = await findPhotoByObjectKey(weddingId, ticket.k);
  if (!existing) {
    if (!(PHOTO_FORMATS as readonly string[]).includes(upload.format)) {
      await storage.deleteImage(ticket.k);
      throw invalid("file", FILE_TYPE_MESSAGE);
    }
    if (upload.bytes > MAX_PHOTO_BYTES) {
      await storage.deleteImage(ticket.k);
      throw invalid("file", FILE_SIZE_MESSAGE);
    }
  }

  // The album may have been archived since the upload started: keep the photo in "Other".
  const event = ticket.e ? await findWeddingEvent(new Types.ObjectId(ticket.e), weddingId) : null;
  const activeEvent = event && !event.archivedAt ? event : null;
  const photo =
    existing ??
    (await insertPhoto({
      weddingId,
      ...(activeEvent ? { eventId: activeEvent._id } : {}),
      objectKey: ticket.k,
      originalFilename: ticket.f,
      format: upload.format,
      sizeBytes: upload.bytes,
      width: upload.width,
      height: upload.height,
      uploaderType: ticket.t,
      ...(ticket.m ? { uploadedByMembershipId: new Types.ObjectId(ticket.m) } : {}),
      ...(ticket.n ? { uploaderName: ticket.n } : {}),
    }).catch(async (error: unknown) => {
      // Two confirms of the same upload at once: the other one saved it.
      const saved = await findPhotoByObjectKey(weddingId, ticket.k);
      if (saved) return saved;
      throw error;
    }));
  const events = new Map(activeEvent ? [[activeEvent._id.toString(), activeEvent]] : []);
  return toPhotoView(photo, events);
}
