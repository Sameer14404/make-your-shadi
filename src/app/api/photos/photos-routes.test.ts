import { createHash } from "node:crypto";

import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Cloudinary stand-in: records deletions and signs receipts with a known secret. */
const storageState = vi.hoisted(() => ({ deleted: [] as string[], failDelete: false }));
vi.mock("@/server/storage", () => ({
  getPhotoStorage: () => ({
    signUpload: ({ objectKey, formats }: { objectKey: string; formats: readonly string[] }) => ({
      uploadUrl: "https://upload.test/image/upload",
      fields: { public_id: objectKey, allowed_formats: formats.join(","), signature: "sig" },
      expiresAt: new Date(Date.now() + 3600_000),
    }),
    verifyUpload: ({ objectKey, version, signature }: Record<string, string>) =>
      signature === receiptSignature(objectKey, version),
    imageUrl: ({ objectKey, format, variant }: Record<string, string>) =>
      `https://img.test/${variant}/${objectKey}.${format}`,
    deleteImage: async (objectKey: string) => {
      if (storageState.failDelete) {
        const { AppError } = await import("@/server/http/app-error");
        throw new AppError("EXTERNAL_SERVICE_ERROR", "Photo storage isn't responding right now.");
      }
      storageState.deleted.push(objectKey);
    },
  }),
}));

import { EventModel } from "@/modules/events/model";
import { MembershipModel } from "@/modules/memberships/model";
import { PhotoModel } from "@/modules/photos/model";
import { WeddingModel } from "@/modules/weddings/model";
import { RateLimitModel } from "@/server/rate-limit/model";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { GET as settingsGet, PATCH as settingsPatch } from "../gallery/settings/route";
import {
  GET as publicPhotosGet,
  POST as publicConfirm,
} from "../public/galleries/[token]/photos/route";
import { GET as publicGalleryGet } from "../public/galleries/[token]/route";
import { POST as publicUploadUrl } from "../public/galleries/[token]/upload-url/route";
import { POST as createWedding } from "../wedding/route";
import { DELETE as photoDelete } from "./[photoId]/route";
import { GET as albumsGet } from "./albums/route";
import { POST as bulkPost } from "./bulk/route";
import { GET as listGet, POST as confirmPost } from "./route";
import { POST as uploadUrlPost } from "./upload-url/route";

function receiptSignature(objectKey: string, version: string): string {
  return createHash("sha1").update(`${objectKey}:${version}:test-secret`).digest("hex");
}

setupTestDatabase();

beforeEach(() => {
  storageState.deleted.length = 0;
  storageState.failDelete = false;
});

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `ph${count}@example.com`, password: "strong-password" },
      ip: `10.7.${Math.floor(count / 200)}.${count % 200}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function withWedding() {
  const cookie = await signup("Akshay Sharma");
  const response = await createWedding(
    apiRequest("/api/wedding", {
      body: {
        brideName: "Princi",
        groomName: "Akshay",
        weddingDate: "2099-02-14",
        location: { formattedAddress: "Dehradun, Uttarakhand" },
      },
      cookie,
    }),
    {},
  );
  expect(response.status).toBe(201);
  const { data } = await response.json();
  const weddingId = new Types.ObjectId(data.id as string);
  const wedding = await WeddingModel.findById(weddingId).lean();
  return { cookie, weddingId, token: wedding!.gallery.token };
}

async function addManager(weddingId: Types.ObjectId) {
  const cookie = await signup("Rahul");
  const me = await (await meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {})).json();
  await MembershipModel.create({
    userId: new Types.ObjectId(me.data.user.id as string),
    weddingId,
    role: "MANAGER",
    joinedAt: new Date(),
  });
  return cookie;
}

async function addEvent(weddingId: Types.ObjectId, fields: Record<string, unknown> = {}) {
  const event = await EventModel.create({
    weddingId,
    name: "Haldi",
    startsAt: new Date("2099-02-13T04:30:00Z"),
    ...fields,
  });
  return event._id.toString();
}

const file = { filename: "IMG_1001.jpg", mimeType: "image/jpeg", sizeBytes: 2_000_000 };
const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

function receipt(publicId: string, overrides: Record<string, unknown> = {}) {
  return {
    public_id: publicId,
    version: 1712345678,
    signature: receiptSignature(publicId, "1712345678"),
    format: "jpg",
    width: 4000,
    height: 3000,
    bytes: 2_000_000,
    ...overrides,
  };
}

async function ticket(cookie: string, body: Record<string, unknown> = {}) {
  const response = await uploadUrlPost(
    apiRequest("/api/photos/upload-url", { body: { ...file, ...body }, cookie }),
    {},
  );
  expect(response.status).toBe(200);
  return (await response.json()).data as {
    uploadToken: string;
    fields: Record<string, string>;
    uploadUrl: string;
  };
}

/** Requests a ticket, "uploads" and confirms: the whole member flow. */
async function upload(cookie: string, body: Record<string, unknown> = {}) {
  const { uploadToken, fields } = await ticket(cookie, body);
  const response = await confirmPost(
    apiRequest("/api/photos", { body: { uploadToken, upload: receipt(fields.public_id) }, cookie }),
    {},
  );
  expect(response.status).toBe(201);
  return (await response.json()).data as Record<string, unknown>;
}

async function list(cookie: string, query = "") {
  const response = await listGet(apiRequest(`/api/photos${query}`, { method: "GET", cookie }), {});
  return { status: response.status, body: await response.json() };
}

describe("member uploads", () => {
  it("signs an upload in the wedding's own folder and saves the confirmed photo", async () => {
    const { cookie, weddingId } = await withWedding();
    const haldi = await addEvent(weddingId);
    const { uploadToken, fields, uploadUrl } = await ticket(cookie, { eventId: haldi });
    expect(uploadUrl).toBe("https://upload.test/image/upload");
    expect(fields.public_id).toMatch(
      new RegExp(`^weddings/${weddingId.toString()}/photos/[a-f0-9]{32}$`),
    );
    expect(fields.allowed_formats).toBe("jpg,png,webp,heic,heif");

    const response = await confirmPost(
      apiRequest("/api/photos", {
        body: { uploadToken, upload: receipt(fields.public_id) },
        cookie,
      }),
      {},
    );
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({
      eventId: haldi,
      album: "Haldi",
      uploaderType: "MEMBER",
      uploaderName: "Akshay Sharma",
      width: 4000,
      height: 3000,
      thumbUrl: `https://img.test/thumb/${fields.public_id}.jpg`,
    });
    expect(data).not.toHaveProperty("objectKey");
    expect(data).not.toHaveProperty("uploadedByMembershipId");

    // Confirming the same upload again changes nothing.
    const again = await confirmPost(
      apiRequest("/api/photos", {
        body: { uploadToken, upload: receipt(fields.public_id) },
        cookie,
      }),
      {},
    );
    expect((await again.json()).data.id).toBe(data.id);
    expect(await PhotoModel.countDocuments()).toBe(1);
  });

  it("refuses wrong file types, big files and unavailable albums", async () => {
    const { cookie, weddingId } = await withWedding();
    const other = await withWedding();
    const archived = await addEvent(weddingId, { archivedAt: new Date() });
    const foreign = await addEvent(other.weddingId);
    const ask = (body: Record<string, unknown>) =>
      uploadUrlPost(
        apiRequest("/api/photos/upload-url", { body: { ...file, ...body }, cookie }),
        {},
      );

    const gif = await ask({ mimeType: "image/gif" });
    expect(gif.status).toBe(400);
    expect((await gif.json()).error.details.mimeType).toBe(
      "Please choose a JPG, PNG, WebP or HEIC photo.",
    );
    const big = await ask({ sizeBytes: 11 * 1024 * 1024 });
    expect((await big.json()).error.details.sizeBytes).toBe("Each photo can be up to 10 MB.");
    for (const eventId of [archived, foreign, new Types.ObjectId().toString()]) {
      const response = await ask({ eventId });
      expect(response.status).toBe(400);
      expect((await response.json()).error.details.eventId).toMatch(/isn't available/);
    }
    expect((await ask({ eventId: "nope" })).status).toBe(400);
    expect((await ask({ weddingId: other.weddingId.toString() })).status).toBe(400);
  });

  it("only saves uploads Cloudinary really signed, for the ticket's own file", async () => {
    const { cookie } = await withWedding();
    const { uploadToken, fields } = await ticket(cookie);
    const confirm = (body: Record<string, unknown>) =>
      confirmPost(apiRequest("/api/photos", { body, cookie }), {});

    const forged = await confirm({
      uploadToken,
      upload: receipt(fields.public_id, { signature: "a".repeat(40) }),
    });
    expect(forged.status).toBe(400);
    expect((await forged.json()).error.code).toBe("UPLOAD_ERROR");

    const someoneElses = await confirm({ uploadToken, upload: receipt("weddings/x/photos/other") });
    expect(someoneElses.status).toBe(400);

    const [body, mac] = uploadToken.split(".");
    const tampered = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), t: "GUEST" }),
    ).toString("base64url");
    const altered = await confirm({
      uploadToken: `${tampered}.${mac}`,
      upload: receipt(fields.public_id),
    });
    expect(altered.status).toBe(400);
    expect(await PhotoModel.countDocuments()).toBe(0);
  });

  it("removes a stored file that breaks the rules", async () => {
    const { cookie } = await withWedding();
    const { uploadToken, fields } = await ticket(cookie);
    const response = await confirmPost(
      apiRequest("/api/photos", {
        body: { uploadToken, upload: receipt(fields.public_id, { bytes: 11 * 1024 * 1024 }) },
        cookie,
      }),
      {},
    );
    expect(response.status).toBe(400);
    expect(storageState.deleted).toEqual([fields.public_id]);
    expect(await PhotoModel.countDocuments()).toBe(0);
  });

  it("keeps a photo whose album was archived during the upload, under Other memories", async () => {
    const { cookie, weddingId } = await withWedding();
    const haldi = await addEvent(weddingId);
    const { uploadToken, fields } = await ticket(cookie, { eventId: haldi });
    await EventModel.updateOne({ _id: haldi }, { archivedAt: new Date() });
    const response = await confirmPost(
      apiRequest("/api/photos", {
        body: { uploadToken, upload: receipt(fields.public_id) },
        cookie,
      }),
      {},
    );
    expect((await response.json()).data).toMatchObject({ eventId: null, album: "Other memories" });
  });
});

describe("browsing", () => {
  it("lists newest first in cursor pages, by album and by who uploaded", async () => {
    const { cookie, weddingId, token } = await withWedding();
    const haldi = await addEvent(weddingId);
    const sangeet = await addEvent(weddingId, { name: "Sangeet" });
    for (let index = 0; index < 3; index += 1) await upload(cookie, { eventId: haldi });
    await upload(cookie, { eventId: sangeet });
    await upload(cookie);
    // A guest's photo through the gallery link.
    const guestTicket = await (
      await publicUploadUrl(
        apiRequest(`/api/public/galleries/${token}/upload-url`, {
          body: { ...file, eventId: haldi, uploaderName: "Neha" },
        }),
        params({ token }),
      )
    ).json();
    await publicConfirm(
      apiRequest(`/api/public/galleries/${token}/photos`, {
        body: {
          uploadToken: guestTicket.data.uploadToken,
          upload: receipt(guestTicket.data.fields.public_id),
        },
      }),
      params({ token }),
    );

    const first = await list(cookie, "?limit=4");
    expect(first.body.data).toHaveLength(4);
    expect(first.body.data[0]).toMatchObject({ uploaderType: "GUEST", uploaderName: "Neha" });
    const second = await list(cookie, `?limit=4&cursor=${first.body.pagination.nextCursor}`);
    expect(second.body.data).toHaveLength(2);
    expect(second.body.pagination.nextCursor).toBeNull();
    const ids = [...first.body.data, ...second.body.data].map((photo: { id: string }) => photo.id);
    expect(new Set(ids).size).toBe(6);

    expect((await list(cookie, `?album=${haldi}`)).body.data).toHaveLength(4);
    expect((await list(cookie, `?album=${haldi}&uploader=guests`)).body.data).toHaveLength(1);
    expect((await list(cookie, `?uploader=team`)).body.data).toHaveLength(5);
    expect((await list(cookie, "?album=other")).body.data).toHaveLength(1);

    // An archived event's photos move to "Other memories".
    await EventModel.updateOne({ _id: sangeet }, { archivedAt: new Date() });
    expect((await list(cookie, "?album=other")).body.data).toHaveLength(2);
    expect((await list(cookie, `?album=${sangeet}`)).status).toBe(404);

    const albums = await (
      await albumsGet(apiRequest("/api/photos/albums", { method: "GET", cookie }), {})
    ).json();
    expect(albums.data).toEqual({
      total: 6,
      other: 2,
      events: [expect.objectContaining({ id: haldi, name: "Haldi", count: 4 })],
    });

    expect((await list(cookie, "?album=nope")).status).toBe(400);
    expect((await list(cookie, "?cursor=bad")).status).toBe(400);
    expect((await list(cookie, "?limit=500")).status).toBe(400);
  });
});

describe("deleting and moving", () => {
  it("moves selected photos between albums and deletes them from storage too", async () => {
    const { cookie, weddingId } = await withWedding();
    const haldi = await addEvent(weddingId);
    const archived = await addEvent(weddingId, { name: "Old", archivedAt: new Date() });
    const a = await upload(cookie);
    const b = await upload(cookie);
    const bulk = (body: Record<string, unknown>) =>
      bulkPost(apiRequest("/api/photos/bulk", { body, cookie }), {});

    const moved = await bulk({ action: "move", photoIds: [a.id, b.id], eventId: haldi });
    expect((await moved.json()).data).toEqual({ count: 2 });
    expect((await list(cookie, `?album=${haldi}`)).body.data).toHaveLength(2);
    expect((await bulk({ action: "move", photoIds: [a.id], eventId: archived })).status).toBe(400);
    await bulk({ action: "move", photoIds: [a.id], eventId: null });
    expect((await list(cookie, "?album=other")).body.data).toHaveLength(1);

    storageState.failDelete = true;
    const failed = await bulk({ action: "delete", photoIds: [a.id, b.id] });
    expect(failed.status).toBe(503);
    expect(await PhotoModel.countDocuments()).toBe(2);

    storageState.failDelete = false;
    const deleted = await bulk({ action: "delete", photoIds: [a.id, b.id] });
    expect((await deleted.json()).data).toEqual({ count: 2 });
    expect(storageState.deleted).toHaveLength(2);
    expect(await PhotoModel.countDocuments()).toBe(0);

    expect((await bulk({ action: "delete", photoIds: [] })).status).toBe(400);
    expect((await bulk({ action: "archive", photoIds: [a.id] })).status).toBe(400);
  });

  it("deletes one photo", async () => {
    const { cookie } = await withWedding();
    const photo = await upload(cookie);
    const remove = (id: string) =>
      photoDelete(
        apiRequest(`/api/photos/${id}`, { method: "DELETE", cookie }),
        params({ photoId: id }),
      );
    expect((await remove(photo.id as string)).status).toBe(200);
    expect((await remove(photo.id as string)).status).toBe(404);
    expect((await remove("bad")).status).toBe(400);
  });
});

describe("gallery settings and the guest gallery", () => {
  it("lets any member open or pause the gallery and guest uploads", async () => {
    const { cookie, weddingId, token } = await withWedding();
    const manager = await addManager(weddingId);
    const settings = await (
      await settingsGet(apiRequest("/api/gallery/settings", { method: "GET", cookie }), {})
    ).json();
    expect(settings.data).toEqual({
      isEnabled: true,
      guestUploadsEnabled: true,
      galleryUrl: `http://localhost:3000/gallery/${token}`,
    });

    const patch = (body: unknown) =>
      settingsPatch(
        apiRequest("/api/gallery/settings", { method: "PATCH", body, cookie: manager }),
        {},
      );
    expect(
      (await (await patch({ guestUploadsEnabled: false })).json()).data.guestUploadsEnabled,
    ).toBe(false);
    expect((await patch({})).status).toBe(400);
    expect((await patch({ token: "x" })).status).toBe(400);

    const paused = await publicUploadUrl(
      apiRequest(`/api/public/galleries/${token}/upload-url`, { body: file }),
      params({ token }),
    );
    expect(paused.status).toBe(403);
    expect((await paused.json()).error.message).toBe("The couple has paused photo uploads.");

    await patch({ isEnabled: false });
    const closed = await publicGalleryGet(
      apiRequest(`/api/public/galleries/${token}`, { method: "GET" }),
      params({ token }),
    );
    expect(closed.status).toBe(404);
  });

  it("shows guests the couple, albums and photos, and nothing private", async () => {
    const { cookie, weddingId, token } = await withWedding();
    await WeddingModel.updateOne({ _id: weddingId }, { "location.city": "Dehradun" });
    const haldi = await addEvent(weddingId);
    await upload(cookie, { eventId: haldi });

    const response = await publicGalleryGet(
      apiRequest(`/api/public/galleries/${token}`, { method: "GET" }),
      params({ token }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    const { data } = await response.json();
    expect(data).toEqual({
      wedding: {
        brideName: "Princi",
        groomName: "Akshay",
        weddingDate: "2099-02-14",
        city: "Dehradun",
        timeZone: expect.any(String),
      },
      guestUploadsEnabled: true,
      albums: { total: 1, other: 0, events: [expect.objectContaining({ id: haldi, count: 1 })] },
    });

    const photos = await (
      await publicPhotosGet(
        apiRequest(`/api/public/galleries/${token}/photos?album=${haldi}`, { method: "GET" }),
        params({ token }),
      )
    ).json();
    expect(photos.data).toHaveLength(1);
    expect(Object.keys(photos.data[0]).sort()).toEqual(
      [
        "album",
        "createdAt",
        "downloadUrl",
        "eventId",
        "height",
        "id",
        "thumbUrl",
        "uploaderName",
        "uploaderType",
        "viewUrl",
        "width",
      ].sort(),
    );

    for (const bad of ["nope", "A".repeat(43)]) {
      const missing = await publicGalleryGet(
        apiRequest(`/api/public/galleries/${bad}`, { method: "GET" }),
        params({ token: bad }),
      );
      expect(missing.status).toBe(404);
    }
  });

  it("lets guests upload from an event QR code, but not from other websites", async () => {
    const { cookie, weddingId, token } = await withWedding();
    const haldi = await addEvent(weddingId);
    const ask = await publicUploadUrl(
      apiRequest(`/api/public/galleries/${token}/upload-url`, {
        body: { ...file, eventId: haldi, uploaderName: "  Neha  " },
      }),
      params({ token }),
    );
    expect(ask.status).toBe(200);
    const { uploadToken, fields } = (await ask.json()).data;
    const saved = await publicConfirm(
      apiRequest(`/api/public/galleries/${token}/photos`, {
        body: { uploadToken, upload: receipt(fields.public_id) },
      }),
      params({ token }),
    );
    expect(saved.status).toBe(201);
    expect((await saved.json()).data).toMatchObject({
      album: "Haldi",
      uploaderType: "GUEST",
      uploaderName: "Neha",
    });
    const stored = await PhotoModel.findOne().lean();
    expect(stored?.uploadedByMembershipId).toBeUndefined();
    expect((await list(cookie, "?uploader=guests")).body.data).toHaveLength(1);

    const crossSite = await publicUploadUrl(
      apiRequest(`/api/public/galleries/${token}/upload-url`, {
        body: file,
        origin: "https://evil.example",
      }),
      params({ token }),
    );
    expect(crossSite.status).toBe(403);
  });

  it("rate limits gallery views per IP", async () => {
    const { token } = await withWedding();
    const view = () =>
      publicGalleryGet(
        apiRequest(`/api/public/galleries/${token}`, { method: "GET", ip: "10.99.0.1" }),
        params({ token }),
      );
    expect((await view()).status).toBe(200);
    await RateLimitModel.updateMany({ key: /^gallery-view:ip:/ }, { count: 10_000 });
    expect((await view()).status).toBe(429);
  });
});

describe("tenant isolation and sign-in", () => {
  it("keeps each wedding's photos, uploads and settings to itself", async () => {
    const a = await withWedding();
    const b = await withWedding();
    const photo = await upload(a.cookie);
    const { uploadToken, fields } = await ticket(a.cookie);

    expect((await list(b.cookie)).body.data).toHaveLength(0);
    const removed = await photoDelete(
      apiRequest(`/api/photos/${photo.id}`, { method: "DELETE", cookie: b.cookie }),
      params({ photoId: photo.id as string }),
    );
    expect(removed.status).toBe(404);
    const moved = await bulkPost(
      apiRequest("/api/photos/bulk", {
        body: { action: "move", photoIds: [photo.id], eventId: null },
        cookie: b.cookie,
      }),
      {},
    );
    expect(moved.status).toBe(404);

    // A's ticket can't be confirmed into B's wedding, by B's members or B's guests.
    const stolen = await confirmPost(
      apiRequest("/api/photos", {
        body: { uploadToken, upload: receipt(fields.public_id) },
        cookie: b.cookie,
      }),
      {},
    );
    expect(stolen.status).toBe(404);
    const viaGuests = await publicConfirm(
      apiRequest(`/api/public/galleries/${b.token}/photos`, {
        body: { uploadToken, upload: receipt(fields.public_id) },
      }),
      params({ token: b.token }),
    );
    expect(viaGuests.status).toBe(404);
    expect(await PhotoModel.countDocuments({ weddingId: b.weddingId })).toBe(0);
  });

  it("needs a signed-in member", async () => {
    expect((await list("")).status).toBe(401);
    const noWedding = await signup();
    expect((await list(noWedding)).status).toBe(404);
  });
});
