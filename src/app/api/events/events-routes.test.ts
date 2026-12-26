import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { EventModel } from "@/modules/events/model";
import { updateEventIfUnchanged } from "@/modules/events/repository";
import { MembershipModel } from "@/modules/memberships/model";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { POST as createWedding } from "../wedding/route";
import { DELETE as eventDelete, GET as eventGet, PATCH as eventPatch } from "./[eventId]/route";
import { GET as listGet, POST as createPost } from "./route";

setupTestDatabase();

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `ev${count}@example.com`, password: "strong-password" },
      ip: `10.4.${Math.floor(count / 200)}.${count % 200}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function withWedding(brideName = "Princi") {
  const cookie = await signup("Akshay");
  const response = await createWedding(
    apiRequest("/api/wedding", {
      body: {
        brideName,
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

const mehendi = {
  name: "Mehendi & Haldi",
  type: "MEHENDI",
  startsAt: "2099-02-12T05:30:00.000Z",
  endsAt: "2099-02-12T09:30:00.000Z",
  venueName: "Family courtyard",
  address: "Rajpur Road, Dehradun",
  dressCode: "Yellow & green",
  theme: "Haldi & Marigold",
  description: "Morning haldi with family brunch.",
};

const create = (cookie: string | undefined, body: unknown, origin?: string) =>
  createPost(apiRequest("/api/events", { body, cookie, ...(origin ? { origin } : {}) }), {});
const list = (cookie: string | undefined, query = "") =>
  listGet(apiRequest(`/api/events${query}`, { method: "GET", cookie }), {});
const ctx = (eventId: string) => ({ params: Promise.resolve({ eventId }) });
const get = (cookie: string, id: string) =>
  eventGet(apiRequest(`/api/events/${id}`, { method: "GET", cookie }), ctx(id));
const patch = (cookie: string, id: string, body: unknown) =>
  eventPatch(apiRequest(`/api/events/${id}`, { method: "PATCH", body, cookie }), ctx(id));
const archive = (cookie: string, id: string) =>
  eventDelete(apiRequest(`/api/events/${id}`, { method: "DELETE", cookie }), ctx(id));

async function createdId(cookie: string, body: unknown = mehendi) {
  const response = await create(cookie, body);
  expect(response.status).toBe(201);
  return (await response.json()).data.id as string;
}

describe("events API", () => {
  it("creates an event with every field, including the theme", async () => {
    const { cookie } = await withWedding();
    const response = await create(cookie, mehendi);
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({ ...mehendi, archivedAt: null });
    expect(data.id).toMatch(/^[0-9a-f]{24}$/);
  });

  it("needs only a name and start; blanks are stored as not set", async () => {
    const { cookie } = await withWedding();
    const response = await create(cookie, {
      name: "Family dinner",
      startsAt: "2099-02-10T14:00:00+05:30",
      venueName: "  ",
    });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({ type: null, endsAt: null, venueName: null });
    expect(data.startsAt).toBe("2099-02-10T08:30:00.000Z");
  });

  it("validates the input", async () => {
    const { cookie } = await withWedding();
    const bad = async (body: unknown) => {
      const response = await create(cookie, body);
      expect(response.status).toBe(400);
      return (await response.json()).error;
    };
    expect((await bad({ ...mehendi, name: " " })).details).toHaveProperty("name");
    expect((await bad({ ...mehendi, endsAt: mehendi.startsAt })).details).toHaveProperty("endsAt");
    await bad({ ...mehendi, type: "BIRTHDAY" });
    await bad({ ...mehendi, startsAt: "2099-02-12 11:00" }); // no offset
    await bad({ ...mehendi, weddingId: new Types.ObjectId().toString() });
    await bad({ ...mehendi, name: "x".repeat(101) });
  });

  it("lists in start order, hides archived unless asked, and filters by time", async () => {
    const { cookie } = await withWedding();
    const late = await createdId(cookie, { name: "Reception", startsAt: "2099-02-15T13:30:00Z" });
    const early = await createdId(cookie, { name: "Roka", startsAt: "2099-01-01T06:00:00Z" });
    const middle = await createdId(cookie, mehendi);
    await archive(cookie, early);

    const names = async (query = "") =>
      (await (await list(cookie, query)).json()).data.map((e: { name: string }) => e.name);
    expect(await names()).toEqual(["Mehendi & Haldi", "Reception"]);
    expect(await names("?includeArchived=true")).toEqual(["Roka", "Mehendi & Haldi", "Reception"]);
    expect(await names("?from=2099-02-13T00:00:00Z")).toEqual(["Reception"]);
    expect((await list(cookie, "?includeArchived=yes")).status).toBe(400);
    expect([late, middle]).toHaveLength(2);
  });

  it("updates part of an event and clears fields with an empty value", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie);
    const response = await patch(cookie, id, { name: "Mehendi", dressCode: "", endsAt: null });
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toMatchObject({
      name: "Mehendi",
      dressCode: null,
      endsAt: null,
      venueName: "Family courtyard",
    });
  });

  it("checks the merged start and end", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie);
    // Moving only the start past the stored end is refused.
    const response = await patch(cookie, id, { startsAt: "2099-02-12T10:00:00Z" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.details).toHaveProperty("endsAt");
    expect((await patch(cookie, id, {})).status).toBe(400);
  });

  it("refuses an edit based on an old version", async () => {
    const { cookie, weddingId } = await withWedding();
    const id = new Types.ObjectId(await createdId(cookie));
    const { __v: version } = (await EventModel.findById(id).lean())!;

    // Someone else saves first, so the version we read is now stale.
    expect((await patch(cookie, id.toString(), { name: "Theirs" })).status).toBe(200);
    const stale = await updateEventIfUnchanged(id, weddingId, version, { name: "Ours" }, []);
    expect(stale).toBeNull();
    expect((await EventModel.findById(id).lean())!.name).toBe("Theirs");

    // A fresh read succeeds.
    const fresh = (await EventModel.findById(id).lean())!.__v;
    expect(await updateEventIfUnchanged(id, weddingId, fresh, { name: "Ours" }, [])).toMatchObject({
      name: "Ours",
    });
  });

  it("refuses a form save based on a version someone else has since changed", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie);
    expect((await (await get(cookie, id)).json()).data.version).toBe(0);
    expect((await patch(cookie, id, { venueName: "Lawn", version: 0 })).status).toBe(200);
    const stale = await patch(cookie, id, { venueName: "Terrace", version: 0 });
    expect(stale.status).toBe(409);
    expect((await stale.json()).error.code).toBe("CONFLICT");
    expect((await EventModel.findById(id).lean())!.venueName).toBe("Lawn");
    expect((await patch(cookie, id, { venueName: "Terrace", version: 1 })).status).toBe(200);
  });

  it("archives instead of deleting; archived events are read-only", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie);
    const response = await archive(cookie, id);
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.archivedAt).not.toBeNull();
    expect(await EventModel.countDocuments({ _id: id })).toBe(1);

    const edit = await patch(cookie, id, { name: "Changed" });
    expect(edit.status).toBe(409);
    expect((await edit.json()).error.code).toBe("EVENT_ARCHIVED");
    expect((await archive(cookie, id)).status).toBe(200); // again: no change
    expect((await get(cookie, id)).status).toBe(200);
  });

  it("lets Managers plan events too", async () => {
    const { cookie, weddingId } = await withWedding();
    const manager = await addManager(weddingId);
    const id = await createdId(manager);
    expect((await patch(manager, id, { name: "Sangeet" })).status).toBe(200);
    expect((await archive(manager, id)).status).toBe(200);
    expect((await (await list(cookie, "?includeArchived=true")).json()).data).toHaveLength(1);
  });

  it("never shows or changes another wedding's events", async () => {
    const a = await withWedding("Princi");
    const b = await withWedding("Riya");
    const id = await createdId(b.cookie);

    expect((await get(a.cookie, id)).status).toBe(404);
    expect((await patch(a.cookie, id, { name: "Hijacked" })).status).toBe(404);
    expect((await archive(a.cookie, id)).status).toBe(404);
    expect((await (await list(a.cookie, "?includeArchived=true")).json()).data).toEqual([]);
    const stored = await EventModel.findById(id).lean();
    expect(stored).toMatchObject({ name: "Mehendi & Haldi" });
    expect(stored!.archivedAt).toBeUndefined();
    expect(stored!.weddingId.equals(b.weddingId)).toBe(true);
  });

  it("needs a session, a wedding, a valid id and a same-origin write", async () => {
    const { cookie } = await withWedding();
    expect((await list(undefined)).status).toBe(401);
    expect((await create(undefined, mehendi)).status).toBe(401);
    expect((await create(cookie, mehendi, "https://evil.example")).status).toBe(403);
    expect((await get(cookie, "not-an-id")).status).toBe(400);
    expect((await get(cookie, new Types.ObjectId().toString())).status).toBe(404);
    const noWedding = await signup();
    expect((await list(noWedding)).status).toBe(404);
  });
});
