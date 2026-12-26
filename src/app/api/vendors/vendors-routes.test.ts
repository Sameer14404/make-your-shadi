import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { EventModel } from "@/modules/events/model";
import { ExpenseModel } from "@/modules/expenses/model";
import { MembershipModel } from "@/modules/memberships/model";
import { VendorModel } from "@/modules/vendors/model";
import { WeddingModel } from "@/modules/weddings/model";
import type { DiscoveredVendor, VendorSearchInput } from "@/server/places/vendor-discovery-service";
import { AppError } from "@/server/http/app-error";

const google = vi.hoisted(() => ({
  searches: [] as VendorSearchInput[],
  places: [] as DiscoveredVendor[],
  nextPageToken: null as string | null,
  down: false,
}));

vi.mock("@/server/places", () => ({
  getVendorDiscoveryService: () => ({
    async search(input: VendorSearchInput) {
      if (google.down) {
        throw new AppError(
          "EXTERNAL_SERVICE_ERROR",
          "Vendor discovery is temporarily unavailable.",
        );
      }
      google.searches.push(input);
      return { places: google.places, nextPageToken: google.nextPageToken };
    },
    async getPlaceDetails(id: string) {
      if (google.down) {
        throw new AppError(
          "EXTERNAL_SERVICE_ERROR",
          "Vendor discovery is temporarily unavailable.",
        );
      }
      return google.places.find((p) => p.googlePlaceId === id) ?? null;
    },
  }),
}));

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { POST as expenseCreate } from "../expenses/route";
import { GET as searchGet } from "../vendor-discovery/search/route";
import { POST as createWedding } from "../wedding/route";
import { DELETE as vendorDelete, GET as vendorGet, PATCH as vendorPatch } from "./[vendorId]/route";
import { POST as fromPlacePost } from "./from-place/route";
import { GET as listGet, POST as createPost } from "./route";

setupTestDatabase();

const lens: DiscoveredVendor = {
  googlePlaceId: "ChIJlens_and_light_01",
  name: "Lens & Light Studio",
  rating: 4.8,
  ratingCount: 212,
  address: "Rajpur Road, Dehradun",
  latitude: 30.35,
  longitude: 78.06,
  phone: "+91 98970 11223",
  website: "https://lensandlight.in/",
  mapsUrl: "https://maps.google.com/?cid=1",
};

beforeEach(() => {
  google.searches.length = 0;
  google.places = [lens];
  google.nextPageToken = null;
  google.down = false;
});

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `vn${count}@example.com`, password: "strong-password" },
      ip: `10.9.${Math.floor(count / 200)}.${count % 200}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function withWedding(name = "Akshay") {
  const cookie = await signup(name);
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

const base = { name: "Shree Caterers", category: "CATERER" };
const create = (cookie: string | undefined, body: unknown) =>
  createPost(apiRequest("/api/vendors", { body, cookie }), {});
const fromPlace = (cookie: string, body: unknown) =>
  fromPlacePost(apiRequest("/api/vendors/from-place", { body, cookie }), {});
const list = (cookie: string, query = "") =>
  listGet(apiRequest(`/api/vendors${query}`, { method: "GET", cookie }), {});
const ctx = (vendorId: string) => ({ params: Promise.resolve({ vendorId }) });
const get = (cookie: string, id: string) =>
  vendorGet(apiRequest(`/api/vendors/${id}`, { method: "GET", cookie }), ctx(id));
const patch = (cookie: string, id: string, body: unknown) =>
  vendorPatch(apiRequest(`/api/vendors/${id}`, { method: "PATCH", body, cookie }), ctx(id));
const archive = (cookie: string, id: string) =>
  vendorDelete(apiRequest(`/api/vendors/${id}`, { method: "DELETE", cookie }), ctx(id));
const search = (cookie: string, query: string) =>
  searchGet(apiRequest(`/api/vendor-discovery/search?${query}`, { method: "GET", cookie }), {});

async function createdId(cookie: string, body: Record<string, unknown> = base) {
  const response = await create(cookie, body);
  expect(response.status).toBe(201);
  return (await response.json()).data.id as string;
}

describe("vendors API", () => {
  it("adds a vendor by hand, with events and an agreed cost in paise", async () => {
    const { cookie, weddingId } = await withWedding();
    const event = await EventModel.create({
      weddingId,
      name: "Sangeet",
      startsAt: new Date("2099-02-13T13:00:00Z"),
    });
    const response = await create(cookie, {
      ...base,
      contactPerson: " Rohit ",
      phone: "+91 98110 44210",
      email: "hello@shree.in",
      website: "shree.in",
      totalAgreedCostPaise: 42_000_000,
      eventIds: [event._id.toString(), event._id.toString()],
      notes: "",
    });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({
      name: "Shree Caterers",
      category: "CATERER",
      contactPerson: "Rohit",
      website: "https://shree.in",
      totalAgreedCostPaise: 42_000_000,
      spentPaise: 0,
      events: [{ name: "Sangeet" }],
      notes: null,
      source: "MANUAL",
      archivedAt: null,
    });
  });

  it("validates strictly", async () => {
    const { cookie } = await withWedding();
    const bad = async (body: unknown) => {
      const response = await create(cookie, body);
      expect(response.status).toBe(400);
      return (await response.json()).error.details ?? {};
    };
    expect((await bad({ ...base, name: " " })).name).toBe("Please enter the vendor's name.");
    expect((await bad({ ...base, email: "nope" })).email).toBe("Enter a valid email address.");
    await bad({ ...base, category: "ASTROLOGER" });
    await bad({ ...base, website: "javascript:alert(1)" });
    await bad({ ...base, totalAgreedCostPaise: 10.5 });
    await bad({ ...base, eventIds: ["bad"] });
    await bad({ ...base, source: "GOOGLE_PLACES" });
    await bad({ ...base, weddingId: new Types.ObjectId().toString() });
    expect(await VendorModel.countDocuments()).toBe(0);
  });

  it("refuses events of another wedding", async () => {
    const a = await withWedding();
    const b = await withWedding("Other");
    const theirs = await EventModel.create({
      weddingId: b.weddingId,
      name: "Haldi",
      startsAt: new Date("2099-02-12T04:30:00Z"),
    });
    const response = await create(a.cookie, { ...base, eventIds: [theirs._id.toString()] });
    expect(response.status).toBe(400);
  });

  it("searches Google near the wedding and marks places already added", async () => {
    const { cookie, weddingId } = await withWedding();
    await WeddingModel.updateOne(
      { _id: weddingId },
      {
        $set: {
          "location.city": "Dehradun",
          "location.state": "Uttarakhand",
          "location.latitude": 30.32,
          "location.longitude": 78.03,
        },
      },
    );
    google.nextPageToken = "next-page";
    let response = await search(cookie, "category=PHOTOGRAPHER");
    expect(response.status).toBe(200);
    let { data } = await response.json();
    expect(google.searches[0]).toMatchObject({
      textQuery: "wedding photographers near Dehradun, Uttarakhand",
      near: { latitude: 30.32, longitude: 78.03, radiusMeters: 30_000 },
    });
    expect(data).toMatchObject({
      heading: "Wedding photographers near Dehradun, Uttarakhand",
      nextPageToken: "next-page",
      results: [{ googlePlaceId: lens.googlePlaceId, inMyVendors: false, rating: 4.8 }],
    });
    expect(data.results[0].distanceKm).toBeGreaterThan(0);

    expect(
      (await fromPlace(cookie, { googlePlaceId: lens.googlePlaceId, category: "PHOTOGRAPHER" }))
        .status,
    ).toBe(201);
    response = await search(
      cookie,
      "query=candid%20photographer&near=Mussoorie&pageToken=next-page",
    );
    ({ data } = await response.json());
    // A typed place: no coordinates, no distance.
    expect(google.searches[1]).toMatchObject({
      textQuery: "candid photographer near Mussoorie",
      near: undefined,
      pageToken: "next-page",
    });
    expect(data.results[0]).toMatchObject({ inMyVendors: true, distanceKm: null });
  });

  it("needs a category or text, and says when Google is down", async () => {
    const { cookie } = await withWedding();
    expect((await search(cookie, "")).status).toBe(400);
    expect((await search(cookie, "latitude=1&category=DJ")).status).toBe(400);
    google.down = true;
    const response = await search(cookie, "category=DJ");
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("EXTERNAL_SERVICE_ERROR");
  });

  it("asks for a place when the wedding has none", async () => {
    const { cookie, weddingId } = await withWedding();
    await WeddingModel.updateOne({ _id: weddingId }, { $set: { location: {} } });
    expect((await search(cookie, "category=DJ")).status).toBe(400);
    expect((await search(cookie, "category=DJ&near=Rishikesh")).status).toBe(200);
  });

  it("limits searches per member", async () => {
    const { cookie } = await withWedding();
    for (let i = 0; i < 20; i += 1) expect((await search(cookie, "category=DJ")).status).toBe(200);
    expect((await search(cookie, "category=DJ")).status).toBe(429);
  });

  it("stops every Google call for the day once the shared daily cap is used", async () => {
    const a = await withWedding();
    const b = await withWedding("Other");
    for (let i = 0; i < 15; i += 1) {
      expect((await search(a.cookie, "category=DJ")).status).toBe(200);
      expect((await search(b.cookie, "category=DJ")).status).toBe(200);
    }
    const over = await search(a.cookie, "category=DJ");
    expect(over.status).toBe(429);
    expect((await over.json()).error).toMatchObject({
      code: "DISCOVERY_DAILY_LIMIT",
      message: expect.stringContaining("today's limit"),
    });
    // Adding from Google is a Google call too.
    const add = await fromPlace(b.cookie, { googlePlaceId: lens.googlePlaceId, category: "OTHER" });
    expect(add.status).toBe(429);
    expect(google.searches).toHaveLength(30);
  });

  it("adds a Google place from the server's own lookup, once per wedding", async () => {
    const { cookie } = await withWedding();
    const response = await fromPlace(cookie, {
      googlePlaceId: lens.googlePlaceId,
      category: "PHOTOGRAPHER",
      contactPerson: "Riya",
      phone: "",
      totalAgreedCostPaise: 24_000_000,
    });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({
      name: "Lens & Light Studio",
      address: "Rajpur Road, Dehradun",
      website: "https://lensandlight.in/",
      phone: null, // the member cleared it
      contactPerson: "Riya",
      source: "GOOGLE_PLACES",
      googlePlaceId: lens.googlePlaceId,
    });
    const again = await fromPlace(cookie, { googlePlaceId: lens.googlePlaceId, category: "OTHER" });
    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe("VENDOR_ALREADY_ADDED");
    const unknown = await fromPlace(cookie, {
      googlePlaceId: "ChIJunknown_place",
      category: "OTHER",
    });
    expect(unknown.status).toBe(400);
  });

  it("edits with a version check, archives, lists archived and restores", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie);
    const edited = await patch(cookie, id, {
      version: 0,
      phone: "+91 90000 00000",
      totalAgreedCostPaise: null,
    });
    expect(edited.status).toBe(200);
    expect((await edited.json()).data).toMatchObject({ phone: "+91 90000 00000", version: 1 });
    expect((await patch(cookie, id, { version: 0, name: "Old" })).status).toBe(409);
    expect((await patch(cookie, id, {})).status).toBe(400);

    expect((await archive(cookie, id)).status).toBe(200);
    expect(await VendorModel.countDocuments()).toBe(1);
    expect((await (await list(cookie)).json()).pagination.total).toBe(0);
    const all = await (await list(cookie, "?includeArchived=true")).json();
    expect(all.data[0].archivedAt).not.toBeNull();
    const restored = await patch(cookie, id, { archived: false });
    expect((await restored.json()).data.archivedAt).toBeNull();
  });

  it("links expenses to current vendors and sums what was spent", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie);
    const expense = (body: Record<string, unknown>) =>
      expenseCreate(
        apiRequest("/api/expenses", {
          body: {
            title: "Deposit",
            amountPaise: 2_000_000,
            expenseDate: "2099-01-01",
            category: "CATERING",
            ...body,
          },
          cookie,
        }),
        {},
      );
    const linked = await expense({ vendorId: id });
    expect(linked.status).toBe(201);
    expect((await linked.json()).data.vendor).toEqual({ id, name: "Shree Caterers" });
    await expense({ vendorId: id, amountPaise: 50 });
    expect((await (await get(cookie, id)).json()).data.spentPaise).toBe(2_000_050);

    await archive(cookie, id);
    expect((await expense({ vendorId: id })).status).toBe(400);
    expect(await ExpenseModel.countDocuments({ vendorId: new Types.ObjectId(id) })).toBe(2);
  });

  it("lets Managers do everything Admins can", async () => {
    const { cookie, weddingId } = await withWedding();
    const manager = await addManager(weddingId);
    const id = await createdId(manager);
    expect((await get(cookie, id)).status).toBe(200);
    expect((await patch(manager, id, { name: "Changed" })).status).toBe(200);
    expect((await archive(manager, id)).status).toBe(200);
    expect(
      (await fromPlace(manager, { googlePlaceId: lens.googlePlaceId, category: "PHOTOGRAPHER" }))
        .status,
    ).toBe(201);
  });

  it("keeps weddings apart", async () => {
    const a = await withWedding();
    const b = await withWedding("Other");
    const theirs = await createdId(b.cookie);
    expect((await get(a.cookie, theirs)).status).toBe(404);
    expect((await patch(a.cookie, theirs, { name: "Mine" })).status).toBe(404);
    expect((await archive(a.cookie, theirs)).status).toBe(404);
    expect((await (await list(a.cookie)).json()).pagination.total).toBe(0);
    // Their vendor can't be linked to our expense.
    const response = await expenseCreate(
      apiRequest("/api/expenses", {
        body: {
          title: "x",
          amountPaise: 1,
          expenseDate: "2099-01-01",
          category: "OTHER",
          vendorId: theirs,
        },
        cookie: a.cookie,
      }),
      {},
    );
    expect(response.status).toBe(400);
    // The same Google place can be in both weddings.
    expect(
      (await fromPlace(b.cookie, { googlePlaceId: lens.googlePlaceId, category: "OTHER" })).status,
    ).toBe(201);
    expect(
      (await fromPlace(a.cookie, { googlePlaceId: lens.googlePlaceId, category: "OTHER" })).status,
    ).toBe(201);
    expect((await get(a.cookie, "bad")).status).toBe(400);
    expect((await create(undefined, base)).status).toBe(401);
  });
});
