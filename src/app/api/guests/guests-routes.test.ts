import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { EventModel } from "@/modules/events/model";
import { GuestModel } from "@/modules/guests/model";
import { MembershipModel } from "@/modules/memberships/model";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { GET as publicGet } from "../public/invitations/[token]/route";
import { POST as rsvpPost } from "../public/invitations/[token]/rsvp/route";
import { PATCH as weddingPatch, POST as createWedding } from "../wedding/route";
import { GET as linkGet } from "./[guestId]/invitation-link/route";
import { DELETE as guestDelete, GET as guestGet, PATCH as guestPatch } from "./[guestId]/route";
import { GET as summaryGet } from "./rsvp-summary/route";
import { GET as listGet, POST as createPost } from "./route";

setupTestDatabase();

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `gs${count}@example.com`, password: "strong-password" },
      ip: `10.6.${Math.floor(count / 200)}.${count % 200}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function withWedding() {
  const cookie = await signup("Akshay");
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
  return { cookie, weddingId: new Types.ObjectId(data.id as string) };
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
    name: "Sangeet",
    startsAt: new Date("2099-02-13T13:30:00Z"),
    venueName: "Courtyard Lawn",
    ...fields,
  });
  return event._id.toString();
}

const create = (cookie: string | undefined, body: unknown) =>
  createPost(apiRequest("/api/guests", { body, cookie }), {});
const list = (cookie: string | undefined, query = "") =>
  listGet(apiRequest(`/api/guests${query}`, { method: "GET", cookie }), {});
const ctx = (guestId: string) => ({ params: Promise.resolve({ guestId }) });
const get = (cookie: string, id: string) =>
  guestGet(apiRequest(`/api/guests/${id}`, { method: "GET", cookie }), ctx(id));
const patch = (cookie: string, id: string, body: unknown) =>
  guestPatch(apiRequest(`/api/guests/${id}`, { method: "PATCH", body, cookie }), ctx(id));
const remove = (cookie: string, id: string) =>
  guestDelete(apiRequest(`/api/guests/${id}`, { method: "DELETE", cookie }), ctx(id));
const link = (cookie: string, id: string) =>
  linkGet(apiRequest(`/api/guests/${id}/invitation-link`, { method: "GET", cookie }), ctx(id));
const tctx = (token: string) => ({ params: Promise.resolve({ token }) });
const view = (token: string) =>
  publicGet(apiRequest(`/api/public/invitations/${token}`, { method: "GET" }), tctx(token));
const reply = (token: string, body: unknown, origin?: string | null) =>
  rsvpPost(
    apiRequest(`/api/public/invitations/${token}/rsvp`, {
      body,
      ...(origin !== undefined ? { origin } : {}),
    }),
    tctx(token),
  );

async function createdId(
  cookie: string,
  body: Record<string, unknown> = { name: "Rohan Malhotra" },
) {
  const response = await create(cookie, body);
  expect(response.status).toBe(201);
  return (await response.json()).data.id as string;
}

async function tokenOf(cookie: string, id: string) {
  const response = await link(cookie, id);
  expect(response.status).toBe(200);
  const { url } = (await response.json()).data;
  expect(url).toMatch(/^http:\/\/localhost:3000\/invite\/[A-Za-z0-9_-]{43}$/);
  return url.split("/").pop() as string;
}

describe("guests API", () => {
  it("creates a guest with defaults and never returns the invitation token", async () => {
    const { cookie, weddingId } = await withWedding();
    const eventId = await addEvent(weddingId);
    const response = await create(cookie, {
      name: "  Rohan Malhotra ",
      email: "Rohan.M@Gmail.com",
      phone: "+91 98110 44210",
      side: "GROOM",
      maxGuests: 2,
      invitedEventIds: [eventId, eventId],
      notes: "Vegetarian",
    });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({
      name: "Rohan Malhotra",
      email: "Rohan.M@Gmail.com",
      side: "GROOM",
      maxGuests: 2,
      rsvpStatus: "PENDING",
      attendingCount: null,
      invitationSentAt: null,
      version: 0,
    });
    expect(data.invitedEvents).toEqual([
      expect.objectContaining({ id: eventId, name: "Sangeet", archivedAt: null }),
    ]);
    expect(JSON.stringify(data)).not.toMatch(/invitationToken|emailNormalized/);
    const stored = await GuestModel.findById(data.id).select("+invitationToken").lean();
    expect(stored!.invitationToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(stored!.emailNormalized).toBe("rohan.m@gmail.com");

    const minimal = await (await create(cookie, { name: "Deepak" })).json();
    expect(minimal.data).toMatchObject({ maxGuests: 1, invitedEvents: [], side: null });
  });

  it("validates input", async () => {
    const { cookie } = await withWedding();
    const bad = async (body: unknown, field: string) => {
      const response = await create(cookie, body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.details).toHaveProperty(field);
    };
    await bad({ name: " " }, "name");
    await bad({ name: "A", email: "rohan.malhotra" }, "email");
    await bad({ name: "A", phone: "call me" }, "phone");
    await bad({ name: "A", maxGuests: 0 }, "maxGuests");
    await bad({ name: "A", maxGuests: 2.5 }, "maxGuests");
    await bad({ name: "A", invitedEventIds: ["nope"] }, "invitedEventIds.0");
    expect((await create(cookie, { name: "A", rsvpStatus: "ATTENDING" })).status).toBe(400);
    expect(
      (await create(cookie, { name: "A", weddingId: new Types.ObjectId().toString() })).status,
    ).toBe(400);
  });

  it("refuses archived, missing and other weddings' events, but keeps an archived link on edit", async () => {
    const { cookie, weddingId } = await withWedding();
    const other = await withWedding();
    const foreign = await addEvent(other.weddingId);
    const archived = await addEvent(weddingId, { archivedAt: new Date() });
    for (const eventId of [foreign, archived, new Types.ObjectId().toString()]) {
      const response = await create(cookie, { name: "A", invitedEventIds: [eventId] });
      expect(response.status).toBe(400);
      expect((await response.json()).error.details).toHaveProperty("invitedEventIds");
    }
    const active = await addEvent(weddingId);
    const id = await createdId(cookie, { name: "A", invitedEventIds: [active] });
    await EventModel.updateOne({ _id: active }, { archivedAt: new Date() });
    const keep = await patch(cookie, id, { name: "A2", invitedEventIds: [active] });
    expect(keep.status).toBe(200);
    expect((await keep.json()).data.invitedEvents[0].archivedAt).not.toBeNull();
    expect((await patch(cookie, id, { invitedEventIds: [active, foreign] })).status).toBe(400);
  });

  it("lists by name with search, filters and pages", async () => {
    const { cookie, weddingId } = await withWedding();
    const sangeet = await addEvent(weddingId);
    await createdId(cookie, { name: "zoya Khan", side: "BRIDE", email: "zoya@x.in" });
    await createdId(cookie, { name: "Anita Mehra", side: "GROOM", invitedEventIds: [sangeet] });
    await createdId(cookie, { name: "Meera (Kapoor)", phone: "99104 33821" });
    const names = async (query = "") =>
      (await (await list(cookie, query)).json()).data.map((g: { name: string }) => g.name);
    expect(await names()).toEqual(["Anita Mehra", "Meera (Kapoor)", "zoya Khan"]);
    expect(await names("?search=ZOYA@")).toEqual(["zoya Khan"]);
    expect(await names("?search=(kap")).toEqual(["Meera (Kapoor)"]);
    expect(await names("?search=.*")).toEqual([]);
    expect(await names("?search=33821")).toEqual(["Meera (Kapoor)"]);
    expect(await names(`?eventId=${sangeet}`)).toEqual(["Anita Mehra"]);
    expect(await names("?side=BRIDE")).toEqual(["zoya Khan"]);
    expect(await names("?rsvpStatus=ATTENDING")).toEqual([]);
    expect(await names("?invitationSent=false")).toHaveLength(3);
    const paged = await (await list(cookie, "?page=2&limit=2")).json();
    expect(paged.data.map((g: { name: string }) => g.name)).toEqual(["zoya Khan"]);
    expect(paged.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
    expect((await list(cookie, "?limit=101")).status).toBe(400);
    expect((await list(cookie, "?side=AUNT")).status).toBe(400);
  });

  it("edits, clears optional fields and refuses a stale version", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie, {
      name: "Rohan",
      email: "r@x.in",
      phone: "123",
      side: "GROOM",
      notes: "n",
    });
    const cleared = await patch(cookie, id, {
      email: "",
      phone: "",
      notes: "",
      side: null,
      version: 0,
    });
    expect(cleared.status).toBe(200);
    expect((await cleared.json()).data).toMatchObject({
      email: null,
      phone: null,
      notes: null,
      side: null,
      version: 1,
    });
    const stale = await patch(cookie, id, { name: "Late", version: 0 });
    expect(stale.status).toBe(409);
    expect((await GuestModel.findById(id).lean())!.name).toBe("Rohan");
    expect((await patch(cookie, id, { version: 1 })).status).toBe(400);
  });

  it("shares a stable link; the guest sees only their own invitation and active events", async () => {
    const { cookie, weddingId } = await withWedding();
    const sangeet = await addEvent(weddingId);
    const wedding = await addEvent(weddingId, {
      name: "Wedding",
      startsAt: new Date("2099-02-14T05:30:00Z"),
    });
    const hidden = await addEvent(weddingId, { name: "Cocktail" });
    const id = await createdId(cookie, {
      name: "Rohan",
      email: "r@x.in",
      notes: "private note",
      maxGuests: 2,
      invitedEventIds: [wedding, sangeet, hidden],
    });
    await EventModel.updateOne({ _id: hidden }, { archivedAt: new Date() });
    const token = await tokenOf(cookie, id);
    expect(await tokenOf(cookie, id)).toBe(token);

    const response = await view(token);
    expect(response.status).toBe(200);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const { data } = await response.json();
    expect(data.guest).toEqual({
      name: "Rohan",
      maxGuests: 2,
      rsvpStatus: "PENDING",
      attendingCount: null,
      rsvpMessage: null,
    });
    expect(data.wedding).toMatchObject({
      brideName: "Princi",
      groomName: "Akshay",
      location: "Dehradun",
    });
    expect(data.events.map((e: { name: string }) => e.name)).toEqual(["Sangeet", "Wedding"]);
    const text = JSON.stringify(data);
    for (const secret of ["r@x.in", "private note", id, weddingId.toString(), sangeet]) {
      expect(text).not.toContain(secret);
    }
    for (const badToken of ["short", "x".repeat(43), token.slice(0, -1)]) {
      const missing = await view(badToken);
      expect(missing.status).toBe(404);
    }
  });

  it("takes one RSVP for the whole invitation, within the party size, and lets the guest change it", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie, { name: "Rohan", maxGuests: 2 });
    const token = await tokenOf(cookie, id);

    expect((await reply(token, { status: "ATTENDING", attendingCount: 3 })).status).toBe(400);
    expect((await reply(token, { status: "ATTENDING", attendingCount: 0 })).status).toBe(400);
    expect((await reply(token, { status: "NOT_ATTENDING", attendingCount: 1 })).status).toBe(400);
    // Cross-site posts are refused.
    expect(
      (await reply(token, { status: "ATTENDING", attendingCount: 1 }, "https://evil.example"))
        .status,
    ).toBe(403);

    const yes = await reply(token, {
      status: "ATTENDING",
      attendingCount: 2,
      message: "  Excited! ",
    });
    expect(yes.status).toBe(200);
    expect((await yes.json()).data).toMatchObject({
      status: "ATTENDING",
      attendingCount: 2,
      message: "Excited!",
    });
    const guest = await (await get(cookie, id)).json();
    expect(guest.data).toMatchObject({
      rsvpStatus: "ATTENDING",
      attendingCount: 2,
      rsvpMessage: "Excited!",
    });
    expect(guest.data.rsvpUpdatedAt).not.toBeNull();

    // The party can't shrink below the reply.
    const shrink = await patch(cookie, id, { maxGuests: 1 });
    expect(shrink.status).toBe(400);
    expect((await shrink.json()).error.details.maxGuests).toMatch(/2 are coming/);

    const no = await reply(token, { status: "NOT_ATTENDING", attendingCount: 0 });
    expect((await no.json()).data).toMatchObject({
      status: "NOT_ATTENDING",
      attendingCount: 0,
      message: null,
    });
    expect((await patch(cookie, id, { maxGuests: 1 })).status).toBe(200);
    const after = await reply(token, { status: "ATTENDING", attendingCount: 2 });
    expect(after.status).toBe(400);
    expect((await after.json()).error.message).toMatch(/up to 1 person/);
  });

  it("shows the couple's optional reply-by date and note on the invitation", async () => {
    const { cookie } = await withWedding();
    const token = await tokenOf(cookie, await createdId(cookie));
    const set = (body: unknown) =>
      weddingPatch(apiRequest("/api/wedding", { method: "PATCH", body, cookie }), {});
    expect((await set({ rsvpBy: "20-01-2099" })).status).toBe(400);
    expect((await set({ rsvpBy: "2099-01-20", description: "Come dance with us" })).status).toBe(
      200,
    );
    let wedding = (await (await view(token)).json()).data.wedding;
    expect(wedding).toMatchObject({ rsvpBy: "2099-01-20", welcomeMessage: "Come dance with us" });
    expect((await set({ rsvpBy: null })).status).toBe(200);
    wedding = (await (await view(token)).json()).data.wedding;
    expect(wedding.rsvpBy).toBeNull();
  });

  it("limits replies per wedding, so one wedding can't block another's guests", async () => {
    const { RateLimitModel } = await import("@/server/rate-limit/model");
    const a = await withWedding();
    const b = await withWedding();
    const tokenA = await tokenOf(a.cookie, await createdId(a.cookie));
    const tokenB = await tokenOf(b.cookie, await createdId(b.cookie));
    // Wedding A's quota is used up...
    expect((await reply(tokenA, { status: "ATTENDING", attendingCount: 1 })).status).toBe(200);
    const doc = await RateLimitModel.findOne({ key: /^rsvp:wedding:/ }).lean();
    await RateLimitModel.updateOne({ _id: doc!._id }, { count: 1000 });
    expect((await reply(tokenA, { status: "NOT_ATTENDING", attendingCount: 0 })).status).toBe(429);
    // ...but wedding B's guests can still reply.
    expect((await reply(tokenB, { status: "ATTENDING", attendingCount: 1 })).status).toBe(200);
  });

  it("limits how often one invitation can reply", async () => {
    const { cookie } = await withWedding();
    const token = await tokenOf(cookie, await createdId(cookie, { name: "Rohan", maxGuests: 3 }));
    for (let i = 0; i < 20; i += 1) {
      const response = await reply(token, { status: "ATTENDING", attendingCount: (i % 3) + 1 });
      expect(response.status).toBe(200);
    }
    const blocked = await reply(token, { status: "ATTENDING", attendingCount: 1 });
    expect(blocked.status).toBe(429);
    // Other invitations aren't affected.
    const other = await tokenOf(cookie, await createdId(cookie, { name: "Kavya" }));
    expect((await reply(other, { status: "ATTENDING", attendingCount: 1 })).status).toBe(200);
  });

  it("summarises invitations and people", async () => {
    const { cookie, weddingId } = await withWedding();
    const sangeet = await addEvent(weddingId);
    const a = await createdId(cookie, { name: "A", maxGuests: 4, invitedEventIds: [sangeet] });
    const b = await createdId(cookie, { name: "B", maxGuests: 2 });
    await createdId(cookie, { name: "C", maxGuests: 3 });
    await reply(await tokenOf(cookie, a), { status: "ATTENDING", attendingCount: 3 });
    await reply(await tokenOf(cookie, b), { status: "NOT_ATTENDING", attendingCount: 0 });
    const summary = async (query = "") =>
      (
        await (
          await summaryGet(
            apiRequest(`/api/guests/rsvp-summary${query}`, { method: "GET", cookie }),
            {},
          )
        ).json()
      ).data;
    expect(await summary()).toEqual({
      totalGuests: 3,
      pendingInvitations: 1,
      attendingInvitations: 1,
      notAttendingInvitations: 1,
      totalPeopleAttending: 3,
      totalPeopleInvited: 9,
    });
    expect((await summary(`?eventId=${sangeet}`)).totalGuests).toBe(1);
  });

  it("deletes for real; the link stops working", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie);
    const token = await tokenOf(cookie, id);
    const response = await remove(cookie, id);
    expect(await response.json()).toEqual({ success: true });
    expect(await GuestModel.countDocuments()).toBe(0);
    expect((await view(token)).status).toBe(404);
    expect((await reply(token, { status: "NOT_ATTENDING", attendingCount: 0 })).status).toBe(404);
    expect((await remove(cookie, id)).status).toBe(404);
  });

  it("lets Managers do everything Admins can", async () => {
    const { weddingId } = await withWedding();
    const manager = await addManager(weddingId);
    const id = await createdId(manager);
    expect((await patch(manager, id, { maxGuests: 3 })).status).toBe(200);
    expect((await link(manager, id)).status).toBe(200);
    expect((await remove(manager, id)).status).toBe(200);
  });

  it("keeps weddings apart", async () => {
    const a = await withWedding();
    const b = await withWedding();
    const id = await createdId(a.cookie, { name: "Only in A" });
    expect((await (await list(b.cookie)).json()).data).toEqual([]);
    for (const response of [
      await get(b.cookie, id),
      await patch(b.cookie, id, { name: "Hacked" }),
      await link(b.cookie, id),
      await remove(b.cookie, id),
    ]) {
      expect(response.status).toBe(404);
    }
    expect((await GuestModel.findById(id).lean())!.name).toBe("Only in A");
  });

  it("needs sign-in, a wedding and valid ids", async () => {
    expect((await list(undefined)).status).toBe(401);
    expect((await create(undefined, { name: "A" })).status).toBe(401);
    const noWedding = await signup();
    expect((await list(noWedding)).status).toBe(404);
    const { cookie } = await withWedding();
    expect((await get(cookie, "not-an-id")).status).toBe(400);
    expect((await get(cookie, new Types.ObjectId().toString())).status).toBe(404);
  });
});
