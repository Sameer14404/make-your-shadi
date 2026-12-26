import { createHash } from "node:crypto";

import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Cloudinary stand-in: records deletions and signs receipts with a known secret. */
const storageState = vi.hoisted(() => ({ deleted: [] as string[] }));
vi.mock("@/server/storage", () => ({
  getPhotoStorage: () => ({
    signUpload: ({ objectKey }: { objectKey: string }) => ({
      uploadUrl: "https://upload.test/image/upload",
      fields: { public_id: objectKey, signature: "sig" },
      expiresAt: new Date(Date.now() + 3600_000),
    }),
    verifyUpload: ({ objectKey, version, signature }: Record<string, string>) =>
      signature === receiptSignature(objectKey, version),
    imageUrl: ({ objectKey, format, variant }: Record<string, string>) =>
      `https://img.test/${variant}/${objectKey}.${format}`,
    deleteImage: async (objectKey: string) => {
      storageState.deleted.push(objectKey);
    },
  }),
}));

import { EventModel } from "@/modules/events/model";
import { MembershipModel } from "@/modules/memberships/model";
import { WeddingModel } from "@/modules/weddings/model";

import {
  apiRequest,
  cookieFrom,
  setupTestDatabase,
} from "../../../../../tests/helpers/test-database";
import { GET as meGet } from "../../auth/me/route";
import { POST as signupPost } from "../../auth/signup/route";
import { GET as publicGet } from "../../public/weddings/[slug]/route";
import { DELETE as livestreamDelete, PATCH as livestreamPatch } from "../livestream/route";
import { POST as createWedding } from "../route";
import { POST as confirmPost } from "./images/route";
import { DELETE as photoDelete } from "./photos/[photoId]/route";
import { GET as settingsGet, PATCH as settingsPatch } from "./route";
import { POST as uploadUrlPost } from "./upload-url/route";

function receiptSignature(objectKey: string, version: string): string {
  return createHash("sha1").update(`${objectKey}:${version}:test-secret`).digest("hex");
}

setupTestDatabase();

beforeEach(() => {
  storageState.deleted.length = 0;
});

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `web${count}@example.com`, password: "strong-password" },
      ip: `10.9.${Math.floor(count / 200)}.${count % 200}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function withWedding(bride = "Princi") {
  const cookie = await signup("Akshay Sharma");
  const response = await createWedding(
    apiRequest("/api/wedding", {
      body: {
        brideName: bride,
        groomName: "Akshay",
        weddingDate: "2099-02-14",
        location: { formattedAddress: "Dehradun, Uttarakhand", city: "Dehradun" },
      },
      cookie,
    }),
    {},
  );
  expect(response.status).toBe(201);
  const { data } = await response.json();
  const weddingId = new Types.ObjectId(data.id as string);
  const wedding = await WeddingModel.findOne({ _id: weddingId }).lean();
  return { cookie, weddingId, slug: wedding!.website.slug, galleryToken: wedding!.gallery.token };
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

const get = (cookie: string) =>
  settingsGet(apiRequest("/api/wedding/website", { method: "GET", cookie }), {});
const patch = (cookie: string, body: unknown) =>
  settingsPatch(apiRequest("/api/wedding/website", { method: "PATCH", body, cookie }), {});
const viewPublic = (slug: string, ip = "10.50.0.1") =>
  publicGet(apiRequest(`/api/public/weddings/${slug}`, { method: "GET", ip }), {
    params: Promise.resolve({ slug }),
  });

async function upload(cookie: string, kind: "cover" | "photo") {
  const ticket = await uploadUrlPost(
    apiRequest("/api/wedding/website/upload-url", {
      body: { kind, filename: "couple.jpg", mimeType: "image/jpeg", sizeBytes: 2_000_000 },
      cookie,
    }),
    {},
  );
  if (ticket.status !== 200) return ticket;
  const { data } = await ticket.json();
  const objectKey = data.fields.public_id as string;
  return confirmPost(
    apiRequest("/api/wedding/website/images", {
      body: {
        uploadToken: data.uploadToken,
        upload: {
          public_id: objectKey,
          version: 1,
          signature: receiptSignature(objectKey, "1"),
          format: "jpg",
          width: 1600,
          height: 1067,
          bytes: 2_000_000,
        },
      },
      cookie,
    }),
    {},
  );
}

describe("wedding website", () => {
  it("starts as an unpublished draft that the public can't see", async () => {
    const { cookie, slug } = await withWedding();
    const response = await get(cookie);
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toMatchObject({
      slug,
      path: `/w/${slug}`,
      theme: "CLASSIC",
      isPublished: false,
      blessingLine: "॥ श्री गणेशाय नमः ॥",
      sections: { countdown: true, story: true, events: true, livestream: true, photos: true },
      cover: null,
      photos: [],
      livestream: { youtubeUrl: null, isEnabled: false, embedUrl: null },
    });

    const hidden = await viewPublic(slug);
    expect(hidden.status).toBe(404);
    // Unknown and unpublished look the same.
    const unknown = await viewPublic("no-such-wedding-01012099");
    expect(unknown.status).toBe(404);
    expect((await hidden.json()).error.message).toBe((await unknown.json()).error.message);
  });

  it("lets a Manager design and publish it, and shows only public details", async () => {
    const { weddingId, slug, galleryToken } = await withWedding();
    const manager = await addManager(weddingId);
    await EventModel.create({
      weddingId,
      name: "Haldi",
      type: "HALDI",
      startsAt: new Date("2099-02-12T04:30:00Z"),
      venueName: "Lawn Pavilion",
      address: "Rajpur Road, Dehradun",
      dressCode: "Shades of yellow",
    });
    await EventModel.create({
      weddingId,
      name: "Cancelled cocktail",
      startsAt: new Date("2099-02-11T14:30:00Z"),
      archivedAt: new Date(),
    });

    const saved = await patch(manager, {
      theme: "ROYAL",
      welcomeMessage: "  We joyfully invite you.  ",
      signedBy: "Sharma & Saxena families",
      sections: { story: false },
      livestream: { youtubeUrl: "https://youtu.be/dQw4w9WgXcQ?si=abc", isEnabled: true },
      isPublished: true,
    });
    expect(saved.status).toBe(200);
    const { data } = await saved.json();
    expect(data).toMatchObject({
      theme: "ROYAL",
      welcomeMessage: "We joyfully invite you.",
      isPublished: true,
      sections: { story: false, photos: true },
      livestream: {
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        isEnabled: true,
        embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
      },
    });
    expect(data.publishedAt).toEqual(expect.any(String));

    const response = await viewPublic(slug);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    const site = (await response.json()).data;
    expect(site).toMatchObject({
      brideName: "Princi",
      groomName: "Akshay",
      theme: "ROYAL",
      city: "Dehradun",
      signedBy: "Sharma & Saxena families",
      livestream: {
        embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
        // No WEDDING event yet: the player shows at any time.
        startsAt: null,
      },
    });
    expect(site.events).toHaveLength(1);
    expect(site.events[0]).toMatchObject({
      name: "Haldi",
      dressCode: "Shades of yellow",
      mapsUrl: expect.stringContaining("google.com/maps/search"),
    });
    // Nothing private: no gallery link, no ids of the wedding or its members.
    const text = JSON.stringify(site);
    expect(text).not.toContain(galleryToken);
    expect(text).not.toContain(weddingId.toString());
  });

  it("rejects links that aren't YouTube and fields it doesn't know", async () => {
    const { cookie } = await withWedding();
    for (const youtubeUrl of [
      "https://vimeo.com/123",
      "javascript:alert(1)",
      "https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ",
      "https://www.youtube.com/watch?v=short",
    ]) {
      const response = await patch(cookie, { livestream: { youtubeUrl } });
      expect(response.status).toBe(400);
      expect((await response.json()).error.details).toMatchObject({
        "livestream.youtubeUrl": "That doesn't look like a YouTube link.",
      });
    }
    expect((await patch(cookie, { slug: "my-own-slug" })).status).toBe(400);
    expect((await patch(cookie, { theme: "NEON" })).status).toBe(400);
    expect((await patch(cookie, {})).status).toBe(400);
    // Turning the stream on needs a link first.
    expect((await patch(cookie, { livestream: { isEnabled: true } })).status).toBe(400);
  });

  it("removes the live stream through its own endpoint", async () => {
    const { cookie } = await withWedding();
    await livestreamPatch(
      apiRequest("/api/wedding/livestream", {
        method: "PATCH",
        body: { youtubeUrl: "https://www.youtube.com/live/dQw4w9WgXcQ", isEnabled: true },
        cookie,
      }),
      {},
    );
    const removed = await livestreamDelete(
      apiRequest("/api/wedding/livestream", { method: "DELETE", cookie }),
      {},
    );
    expect((await removed.json()).data).toEqual({
      youtubeUrl: null,
      isEnabled: false,
      embedUrl: null,
    });
  });

  it("keeps the cover and up to 12 photos, with captions and a new order", async () => {
    const { cookie } = await withWedding();
    expect((await upload(cookie, "cover")).status).toBe(201);
    const second = await upload(cookie, "cover");
    const withCover = (await second.json()).data;
    expect(withCover.cover.viewUrl).toContain("https://img.test/view/");
    // The replaced cover is removed from storage.
    expect(storageState.deleted).toHaveLength(1);

    for (let i = 0; i < 12; i += 1) expect((await upload(cookie, "photo")).status).toBe(201);
    const full = await upload(cookie, "photo");
    expect(full.status).toBe(409);
    expect((await full.json()).error.code).toBe("WEBSITE_PHOTOS_FULL");

    const { data } = await (await get(cookie)).json();
    const ids = (data.photos as { id: string }[]).map((photo) => photo.id);
    const reversed = [...ids].reverse().map((id, index) => ({
      id,
      caption: index === 0 ? "The proposal · Mussoorie" : null,
    }));
    const saved = await (await patch(cookie, { photos: reversed })).json();
    expect(saved.data.photos.map((photo: { id: string }) => photo.id)).toEqual([...ids].reverse());
    expect(saved.data.photos[0].caption).toBe("The proposal · Mussoorie");

    // A list that isn't exactly the current photos is refused.
    const stale = await patch(cookie, { photos: reversed.slice(1) });
    expect(stale.status).toBe(409);

    const removed = await photoDelete(
      apiRequest(`/api/wedding/website/photos/${ids[0]}`, { method: "DELETE", cookie }),
      { params: Promise.resolve({ photoId: ids[0] }) },
    );
    expect(removed.status).toBe(200);
    expect((await removed.json()).data.photos).toHaveLength(11);

    const noCover = await (await patch(cookie, { cover: null })).json();
    expect(noCover.data.cover).toBeNull();
  });

  it("refuses an upload receipt that wasn't signed by storage", async () => {
    const { cookie } = await withWedding();
    const ticket = await uploadUrlPost(
      apiRequest("/api/wedding/website/upload-url", {
        body: { kind: "photo", filename: "a.jpg", mimeType: "image/jpeg", sizeBytes: 1000 },
        cookie,
      }),
      {},
    );
    const { data } = await ticket.json();
    const response = await confirmPost(
      apiRequest("/api/wedding/website/images", {
        body: {
          uploadToken: data.uploadToken,
          upload: {
            public_id: data.fields.public_id,
            version: 1,
            signature: "0".repeat(40),
            format: "jpg",
            width: 10,
            height: 10,
            bytes: 1000,
          },
        },
        cookie,
      }),
      {},
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("UPLOAD_ERROR");
  });

  it("keeps each wedding's website to itself", async () => {
    const a = await withWedding();
    const b = await withWedding("Meera");
    await upload(a.cookie, "photo");
    const photoId = (await (await get(a.cookie)).json()).data.photos[0].id as string;

    // Wedding B can't delete or reorder A's photo: it isn't in B's website.
    const del = await photoDelete(
      apiRequest(`/api/wedding/website/photos/${photoId}`, { method: "DELETE", cookie: b.cookie }),
      { params: Promise.resolve({ photoId }) },
    );
    expect(del.status).toBe(404);
    expect((await patch(b.cookie, { photos: [{ id: photoId }] })).status).toBe(409);

    // A ticket from wedding A can't be confirmed into wedding B.
    const ticket = await uploadUrlPost(
      apiRequest("/api/wedding/website/upload-url", {
        body: { kind: "cover", filename: "a.jpg", mimeType: "image/jpeg", sizeBytes: 1000 },
        cookie: a.cookie,
      }),
      {},
    );
    const { data } = await ticket.json();
    const objectKey = data.fields.public_id as string;
    const crossed = await confirmPost(
      apiRequest("/api/wedding/website/images", {
        body: {
          uploadToken: data.uploadToken,
          upload: {
            public_id: objectKey,
            version: 1,
            signature: receiptSignature(objectKey, "1"),
            format: "jpg",
            width: 10,
            height: 10,
            bytes: 1000,
          },
        },
        cookie: b.cookie,
      }),
      {},
    );
    expect(crossed.status).toBe(404);

    // B publishing doesn't publish A.
    await patch(b.cookie, { isPublished: true });
    expect((await viewPublic(a.slug)).status).toBe(404);
    expect((await viewPublic(b.slug)).status).toBe(200);
  });

  it("needs a signed-in member and validates photo ids", async () => {
    const { cookie } = await withWedding();
    expect(
      (await settingsGet(apiRequest("/api/wedding/website", { method: "GET" }), {})).status,
    ).toBe(401);
    const bad = await photoDelete(
      apiRequest("/api/wedding/website/photos/nope", { method: "DELETE", cookie }),
      { params: Promise.resolve({ photoId: "nope" }) },
    );
    expect(bad.status).toBe(400);
  });
});
