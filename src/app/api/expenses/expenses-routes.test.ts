import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { EventModel } from "@/modules/events/model";
import { ExpenseModel } from "@/modules/expenses/model";
import { MembershipModel } from "@/modules/memberships/model";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { POST as createWedding } from "../wedding/route";
import {
  DELETE as expenseDelete,
  GET as expenseGet,
  PATCH as expensePatch,
} from "./[expenseId]/route";
import { GET as listGet, POST as createPost } from "./route";
import { GET as summaryGet } from "./summary/route";

setupTestDatabase();

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `ex${count}@example.com`, password: "strong-password" },
      ip: `10.8.${Math.floor(count / 200)}.${count % 200}`,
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
    name: "Haldi",
    startsAt: new Date("2099-02-12T04:30:00Z"),
    ...fields,
  });
  return event._id.toString();
}

const base = {
  title: "Photographer advance",
  amountPaise: 9_000_000,
  expenseDate: "2099-01-12",
  category: "PHOTOGRAPHY",
};
const create = (cookie: string | undefined, body: unknown) =>
  createPost(apiRequest("/api/expenses", { body, cookie }), {});
const list = (cookie: string, query = "") =>
  listGet(apiRequest(`/api/expenses${query}`, { method: "GET", cookie }), {});
const summary = async (cookie: string, query = "") =>
  (await (
    await summaryGet(apiRequest(`/api/expenses/summary${query}`, { method: "GET", cookie }), {})
  ).json()) as { data: Record<string, unknown> };
const ctx = (expenseId: string) => ({ params: Promise.resolve({ expenseId }) });
const get = (cookie: string, id: string) =>
  expenseGet(apiRequest(`/api/expenses/${id}`, { method: "GET", cookie }), ctx(id));
const patch = (cookie: string, id: string, body: unknown) =>
  expensePatch(apiRequest(`/api/expenses/${id}`, { method: "PATCH", body, cookie }), ctx(id));
const remove = (cookie: string, id: string) =>
  expenseDelete(apiRequest(`/api/expenses/${id}`, { method: "DELETE", cookie }), ctx(id));

async function createdId(cookie: string, body: Record<string, unknown> = base) {
  const response = await create(cookie, body);
  expect(response.status).toBe(201);
  return (await response.json()).data.id as string;
}

describe("expenses API", () => {
  it("creates an expense in paise with the creator from the membership", async () => {
    const { cookie, weddingId } = await withWedding();
    const eventId = await addEvent(weddingId);
    const response = await create(cookie, {
      ...base,
      title: "  Photographer advance ",
      eventId,
      notes: " 50% advance ",
    });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({
      title: "Photographer advance",
      amountPaise: 9_000_000,
      currency: "INR",
      expenseDate: "2099-01-12",
      category: "PHOTOGRAPHY",
      event: { id: eventId, name: "Haldi" },
      notes: "50% advance",
      addedBy: { name: "Akshay" },
      version: 0,
    });
    const stored = await ExpenseModel.findById(data.id).lean();
    expect(stored!.weddingId.equals(weddingId)).toBe(true);
  });

  it("validates strictly: amount, date, category, client wedding ids", async () => {
    const { cookie } = await withWedding();
    const bad = async (body: unknown) => {
      const response = await create(cookie, body);
      expect(response.status).toBe(400);
      return (await response.json()).error.details;
    };
    expect((await bad({ ...base, title: " " })).title).toBe("Please enter what it was for.");
    expect((await bad({ ...base, amountPaise: 0 })).amountPaise).toBe(
      "Enter an amount greater than ₹0.",
    );
    await bad({ ...base, amountPaise: 12.5 });
    await bad({ ...base, amountPaise: "100" });
    await bad({ ...base, expenseDate: "2099-02-30" });
    await bad({ ...base, category: "BUDGET" });
    await bad({ ...base, currency: "USD" });
    await bad({ ...base, weddingId: new Types.ObjectId().toString() });
    await bad({ ...base, createdByMembershipId: new Types.ObjectId().toString() });
    expect(await ExpenseModel.countDocuments()).toBe(0);
  });

  it("refuses another wedding's event and archived events", async () => {
    const a = await withWedding();
    const b = await withWedding("Other");
    const theirs = await addEvent(b.weddingId);
    const archived = await addEvent(a.weddingId, { archivedAt: new Date() });
    for (const eventId of [theirs, archived, new Types.ObjectId().toString()]) {
      const response = await create(a.cookie, { ...base, eventId });
      expect(response.status).toBe(400);
      expect((await response.json()).error.details.eventId).toBeDefined();
    }
  });

  it("lists newest date first, filters, searches and pages", async () => {
    const { cookie, weddingId } = await withWedding();
    const haldi = await addEvent(weddingId);
    await createdId(cookie, {
      ...base,
      title: "Venue booking",
      category: "VENUE",
      amountPaise: 60_000_000,
      expenseDate: "2098-12-20",
    });
    await createdId(cookie, {
      ...base,
      title: "Marigold flowers",
      category: "DECORATION",
      amountPaise: 1_850_000,
      expenseDate: "2099-01-05",
      eventId: haldi,
    });
    await createdId(cookie, { ...base, notes: "balance on the day" });

    const all = await (await list(cookie)).json();
    expect(all.data.map((e: { title: string }) => e.title)).toEqual([
      "Photographer advance",
      "Marigold flowers",
      "Venue booking",
    ]);
    expect(all.pagination).toMatchObject({ page: 1, limit: 20, total: 3 });

    const titles = async (query: string) =>
      (await (await list(cookie, query)).json()).data.map((e: { title: string }) => e.title);
    expect(await titles("?category=VENUE")).toEqual(["Venue booking"]);
    expect(await titles(`?eventId=${haldi}`)).toEqual(["Marigold flowers"]);
    expect(await titles("?eventId=none")).toEqual(["Photographer advance", "Venue booking"]);
    expect(await titles("?from=2099-01-01&to=2099-01-10")).toEqual(["Marigold flowers"]);
    expect(await titles("?search=BALANCE")).toEqual(["Photographer advance"]);
    expect(await titles("?search=.*")).toEqual([]);
    expect(await titles("?limit=1&page=2")).toEqual(["Marigold flowers"]);
    expect((await list(cookie, "?from=2099-02-01&to=2099-01-01")).status).toBe(400);
    expect((await list(cookie, "?eventId=bad")).status).toBe(400);
    expect((await list(cookie, "?weddingId=x")).status).toBe(400);
  });

  it("sums the total and categories in paise, optionally filtered", async () => {
    const { cookie } = await withWedding();
    expect((await summary(cookie)).data).toMatchObject({
      totalExpensePaise: 0,
      count: 0,
      byCategory: [],
      lastAddedAt: null,
    });
    await createdId(cookie, { ...base, category: "VENUE", amountPaise: 60_000_000 });
    await createdId(cookie, { ...base, category: "CATERING", amountPaise: 42_000_000 });
    await createdId(cookie, { ...base, category: "CATERING", amountPaise: 50 });
    const { data } = await summary(cookie);
    expect(data).toMatchObject({
      totalExpensePaise: 102_000_050,
      currency: "INR",
      count: 3,
      byCategory: [
        { category: "VENUE", amountPaise: 60_000_000, count: 1 },
        { category: "CATERING", amountPaise: 42_000_050, count: 2 },
      ],
    });
    expect((await summary(cookie, "?category=CATERING")).data).toMatchObject({
      totalExpensePaise: 42_000_050,
      count: 2,
    });
  });

  it("edits with a version check, clears notes and the event, and deletes for good", async () => {
    const { cookie, weddingId } = await withWedding();
    const haldi = await addEvent(weddingId);
    const id = await createdId(cookie, { ...base, eventId: haldi, notes: "x" });

    const updated = await patch(cookie, id, {
      version: 0,
      amountPaise: 9_500_000,
      notes: "",
      eventId: null,
    });
    expect(updated.status).toBe(200);
    const { data } = await updated.json();
    expect(data).toMatchObject({ amountPaise: 9_500_000, notes: null, event: null, version: 1 });

    const stale = await patch(cookie, id, { version: 0, title: "Old form" });
    expect(stale.status).toBe(409);
    expect((await patch(cookie, id, {})).status).toBe(400);
    expect((await patch(cookie, id, { version: 1, weddingId: "x" })).status).toBe(400);

    expect((await remove(cookie, id)).status).toBe(200);
    expect(await ExpenseModel.countDocuments()).toBe(0);
    expect((await get(cookie, id)).status).toBe(404);
    expect((await remove(cookie, id)).status).toBe(404);
  });

  it("keeps an archived event on an unchanged edit", async () => {
    const { cookie, weddingId } = await withWedding();
    const haldi = await addEvent(weddingId);
    const id = await createdId(cookie, { ...base, eventId: haldi });
    await EventModel.updateOne({ _id: haldi }, { archivedAt: new Date() });
    const response = await patch(cookie, id, { eventId: haldi, title: "Renamed" });
    expect(response.status).toBe(200);
  });

  it("lets Managers do everything Admins can", async () => {
    const { cookie, weddingId } = await withWedding();
    const manager = await addManager(weddingId);
    const id = await createdId(manager);
    expect((await get(cookie, id)).status).toBe(200);
    expect((await (await get(cookie, id)).json()).data.addedBy.name).toBe("Rahul");
    expect((await patch(manager, id, { title: "Changed" })).status).toBe(200);
    expect((await remove(manager, id)).status).toBe(200);
  });

  it("keeps weddings apart: another wedding's expense is a 404 and never listed or summed", async () => {
    const a = await withWedding();
    const b = await withWedding("Other");
    const theirs = await createdId(b.cookie, { ...base, amountPaise: 123 });
    await createdId(a.cookie);

    expect((await get(a.cookie, theirs)).status).toBe(404);
    expect((await patch(a.cookie, theirs, { title: "Mine now" })).status).toBe(404);
    expect((await remove(a.cookie, theirs)).status).toBe(404);
    expect((await (await list(a.cookie)).json()).pagination.total).toBe(1);
    expect((await summary(a.cookie)).data.totalExpensePaise).toBe(9_000_000);
    expect(await ExpenseModel.countDocuments({ _id: theirs })).toBe(1);
    expect((await get(a.cookie, "nope")).status).toBe(400);
  });

  it("needs a signed-in member with a wedding", async () => {
    expect((await create(undefined, base)).status).toBe(401);
    const lonely = await signup("Solo");
    expect((await create(lonely, base)).status).toBe(404);
  });
});
