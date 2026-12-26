import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { EventModel } from "@/modules/events/model";
import { MembershipModel } from "@/modules/memberships/model";
import { TaskModel } from "@/modules/tasks/model";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { DELETE as memberDelete } from "../members/[membershipId]/route";
import { POST as createWedding } from "../wedding/route";
import { DELETE as taskDelete, GET as taskGet, PATCH as taskPatch } from "./[taskId]/route";
import { GET as listGet, POST as createPost } from "./route";

setupTestDatabase();

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `tk${count}@example.com`, password: "strong-password" },
      ip: `10.5.${Math.floor(count / 200)}.${count % 200}`,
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
  const membership = await MembershipModel.create({
    userId: new Types.ObjectId(me.data.user.id as string),
    weddingId,
    role: "MANAGER",
    joinedAt: new Date(),
  });
  return { cookie, membershipId: membership._id.toString() };
}

async function adminMembershipId(weddingId: Types.ObjectId) {
  const admin = await MembershipModel.findOne({ weddingId, role: "ADMIN" }).lean();
  return admin!._id.toString();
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

const create = (cookie: string | undefined, body: unknown, origin?: string) =>
  createPost(apiRequest("/api/tasks", { body, cookie, ...(origin ? { origin } : {}) }), {});
const list = (cookie: string | undefined, query = "") =>
  listGet(apiRequest(`/api/tasks${query}`, { method: "GET", cookie }), {});
const ctx = (taskId: string) => ({ params: Promise.resolve({ taskId }) });
const get = (cookie: string, id: string) =>
  taskGet(apiRequest(`/api/tasks/${id}`, { method: "GET", cookie }), ctx(id));
const patch = (cookie: string, id: string, body: unknown) =>
  taskPatch(apiRequest(`/api/tasks/${id}`, { method: "PATCH", body, cookie }), ctx(id));
const remove = (cookie: string, id: string) =>
  taskDelete(apiRequest(`/api/tasks/${id}`, { method: "DELETE", cookie }), ctx(id));

async function createdId(
  cookie: string,
  body: Record<string, unknown> = { title: "Book photographer" },
) {
  const response = await create(cookie, body);
  expect(response.status).toBe(201);
  return (await response.json()).data.id as string;
}

const titles = async (cookie: string, query = "") =>
  (await (await list(cookie, query)).json()).data.map((t: { title: string }) => t.title);

describe("tasks API", () => {
  it("creates a task with defaults, and with every field", async () => {
    const { cookie, weddingId } = await withWedding();
    const simple = await create(cookie, { title: "  Book venue  " });
    expect(simple.status).toBe(201);
    expect((await simple.json()).data).toMatchObject({
      title: "Book venue",
      priority: "MEDIUM",
      status: "TODO",
      assignee: null,
      event: null,
      dueDate: null,
      completedAt: null,
    });

    const eventId = await addEvent(weddingId);
    const membershipId = await adminMembershipId(weddingId);
    const full = await create(cookie, {
      title: "Order marigolds",
      description: "Rose petals too",
      assignedMembershipId: membershipId,
      eventId,
      dueDate: "2099-02-09T18:30:00.000Z",
      priority: "HIGH",
      status: "COMPLETED",
    });
    const { data } = await full.json();
    expect(data).toMatchObject({
      description: "Rose petals too",
      assignee: { membershipId, name: "Akshay", role: "ADMIN" },
      event: { id: eventId, name: "Haldi", archivedAt: null },
      dueDate: "2099-02-09T18:30:00.000Z",
      priority: "HIGH",
      status: "COMPLETED",
    });
    expect(data.completedAt).not.toBeNull();
    expect(JSON.stringify(data)).not.toContain("@example.com");
  });

  it("validates the input", async () => {
    const { cookie } = await withWedding();
    const bad = async (body: unknown) => {
      const response = await create(cookie, body);
      expect(response.status).toBe(400);
      return (await response.json()).error;
    };
    expect((await bad({ title: " " })).details).toHaveProperty("title");
    await bad({ title: "x".repeat(201) });
    await bad({ title: "Ok", priority: "URGENT" });
    await bad({ title: "Ok", dueDate: "2099-02-10" });
    await bad({ title: "Ok", eventId: "nope" });
    await bad({ title: "Ok", weddingId: new Types.ObjectId().toString() });
    await bad({ title: "Ok", completedAt: new Date().toISOString() });
  });

  it("only links current members and active events of the same wedding", async () => {
    const { cookie, weddingId } = await withWedding();
    const other = await withWedding("Riya");
    const theirEvent = await addEvent(other.weddingId);
    const theirMember = await adminMembershipId(other.weddingId);
    const archived = await addEvent(weddingId, { archivedAt: new Date() });

    for (const body of [
      { title: "x", eventId: theirEvent },
      { title: "x", eventId: archived },
      { title: "x", eventId: new Types.ObjectId().toString() },
      { title: "x", assignedMembershipId: theirMember },
      { title: "x", assignedMembershipId: new Types.ObjectId().toString() },
    ]) {
      const response = await create(cookie, body);
      expect(response.status).toBe(400);
      expect(Object.keys((await response.json()).error.details)).toHaveLength(1);
    }
    expect(await TaskModel.countDocuments()).toBe(0);
  });

  it("orders open tasks by due date, undated last, then completed ones", async () => {
    const { cookie } = await withWedding();
    await createdId(cookie, { title: "No date" });
    await createdId(cookie, { title: "Later", dueDate: "2099-02-10T00:00:00Z" });
    await createdId(cookie, {
      title: "Done",
      status: "COMPLETED",
      dueDate: "2099-01-01T00:00:00Z",
    });
    await createdId(cookie, { title: "Sooner", dueDate: "2099-02-01T00:00:00Z" });
    expect(await titles(cookie)).toEqual(["Sooner", "Later", "No date", "Done"]);

    const page = await (await list(cookie, "?limit=2&page=2")).json();
    expect(page.data.map((t: { title: string }) => t.title)).toEqual(["No date", "Done"]);
    expect(page.pagination).toEqual({ page: 2, limit: 2, total: 4, totalPages: 2 });
    expect((await (await list(cookie)).json()).pagination.limit).toBe(50);
    expect((await list(cookie, "?limit=101")).status).toBe(400);
  });

  it("orders completed tasks by completion, most recent first, whatever their due date", async () => {
    const { cookie, weddingId } = await withWedding();
    await TaskModel.create([
      {
        weddingId,
        title: "Done first",
        status: "COMPLETED",
        dueDate: new Date("2099-03-01T00:00:00Z"),
        completedAt: new Date("2026-01-01T00:00:00Z"),
      },
      {
        weddingId,
        title: "Done last",
        status: "COMPLETED",
        dueDate: new Date("2099-01-01T00:00:00Z"),
        completedAt: new Date("2026-03-01T00:00:00Z"),
      },
      {
        weddingId,
        title: "Done undated",
        status: "COMPLETED",
        completedAt: new Date("2026-02-01T00:00:00Z"),
      },
    ]);
    expect(await titles(cookie)).toEqual(["Done last", "Done undated", "Done first"]);
  });

  it("filters by status, priority, event, assignee and mine", async () => {
    const { cookie, weddingId } = await withWedding();
    const manager = await addManager(weddingId);
    const eventId = await addEvent(weddingId);
    await createdId(cookie, { title: "General", priority: "LOW" });
    await createdId(cookie, { title: "For haldi", eventId, priority: "HIGH" });
    await createdId(cookie, {
      title: "Rahul's",
      assignedMembershipId: manager.membershipId,
      status: "IN_PROGRESS",
    });

    expect(await titles(cookie, "?status=IN_PROGRESS")).toEqual(["Rahul's"]);
    expect(await titles(cookie, "?priority=HIGH")).toEqual(["For haldi"]);
    expect(await titles(cookie, `?eventId=${eventId}`)).toEqual(["For haldi"]);
    expect((await titles(cookie, "?eventId=none")).sort()).toEqual(["General", "Rahul's"]);
    expect((await titles(cookie, "?assignedMembershipId=none")).sort()).toEqual([
      "For haldi",
      "General",
    ]);
    expect(await titles(manager.cookie, "?mine=true")).toEqual(["Rahul's"]);
    expect(await titles(cookie, "?mine=true")).toEqual([]);
    expect(await titles(cookie, `?mine=true&assignedMembershipId=${manager.membershipId}`)).toEqual(
      [],
    );
  });

  it("updates part of a task and keeps completedAt in step with the status", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie, { title: "Book DJ", description: "Bollywood mix" });

    let response = await patch(cookie, id, { status: "COMPLETED" });
    const done = (await response.json()).data;
    expect(done.completedAt).not.toBeNull();

    response = await patch(cookie, id, { title: "Book DJ & dhol", description: "" });
    const edited = (await response.json()).data;
    expect(edited).toMatchObject({
      title: "Book DJ & dhol",
      description: null,
      status: "COMPLETED",
    });
    expect(edited.completedAt).toBe(done.completedAt);

    response = await patch(cookie, id, { status: "TODO" });
    expect((await response.json()).data.completedAt).toBeNull();
    expect((await patch(cookie, id, {})).status).toBe(400);
  });

  it("keeps an archived event link, but won't add a new one", async () => {
    const { cookie, weddingId } = await withWedding();
    const eventId = await addEvent(weddingId);
    const id = await createdId(cookie, { title: "Haldi flowers", eventId });
    await EventModel.updateOne({ _id: eventId }, { $set: { archivedAt: new Date() } });

    const response = await patch(cookie, id, { eventId, title: "Flowers" });
    expect(response.status).toBe(200);
    expect((await response.json()).data.event).toMatchObject({ id: eventId });
    expect((await get(cookie, id)).status).toBe(200);

    const other = await createdId(cookie, { title: "Other" });
    expect((await patch(cookie, other, { eventId })).status).toBe(400);
    expect((await (await patch(cookie, id, { eventId: null })).json()).data.event).toBeNull();
  });

  it("refuses an edit based on an old version", async () => {
    const { cookie, weddingId } = await withWedding();
    const id = new Types.ObjectId(await createdId(cookie));
    const { __v } = (await TaskModel.findById(id).lean())!;
    expect((await patch(cookie, id.toString(), { title: "Theirs" })).status).toBe(200);
    const { updateTaskIfUnchanged } = await import("@/modules/tasks/repository");
    expect(await updateTaskIfUnchanged(id, weddingId, __v, { title: "Ours" }, [])).toBeNull();
    expect((await TaskModel.findById(id).lean())!.title).toBe("Theirs");
  });

  it("refuses a form save based on a version someone else has since changed", async () => {
    const { cookie } = await withWedding();
    const created = await create(cookie, { title: "Book DJ" });
    const { data } = await created.json();
    expect(data.version).toBe(0);

    // Akshay saves first...
    const theirs = await patch(cookie, data.id, { dueDate: "2099-02-01T00:00:00Z", version: 0 });
    expect((await theirs.json()).data.version).toBe(1);
    // ...then Princi saves the form she opened at version 0.
    const ours = await patch(cookie, data.id, { dueDate: "2099-02-05T00:00:00Z", version: 0 });
    expect(ours.status).toBe(409);
    expect((await ours.json()).error.code).toBe("CONFLICT");
    expect((await TaskModel.findById(data.id).lean())!.dueDate!.toISOString()).toBe(
      "2099-02-01T00:00:00.000Z",
    );
    // With the fresh version it goes through; a version alone isn't a change.
    expect((await patch(cookie, data.id, { title: "Book DJ & dhol", version: 1 })).status).toBe(
      200,
    );
    expect((await patch(cookie, data.id, { version: 2 })).status).toBe(400);
  });

  it("deletes for real", async () => {
    const { cookie } = await withWedding();
    const id = await createdId(cookie);
    const response = await remove(cookie, id);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(await TaskModel.countDocuments({ _id: id })).toBe(0);
    expect((await remove(cookie, id)).status).toBe(404);
  });

  it("lets Managers manage tasks too", async () => {
    const { cookie, weddingId } = await withWedding();
    const manager = await addManager(weddingId);
    const id = await createdId(manager.cookie, { title: "Mehendi artist" });
    expect((await patch(manager.cookie, id, { status: "IN_PROGRESS" })).status).toBe(200);
    const adminTask = await createdId(cookie, { title: "Admin's" });
    expect((await remove(manager.cookie, adminTask)).status).toBe(200);
  });

  it("unassigns a removed member's tasks", async () => {
    const { cookie, weddingId } = await withWedding();
    const manager = await addManager(weddingId);
    const id = await createdId(cookie, { title: "x", assignedMembershipId: manager.membershipId });
    const response = await memberDelete(
      apiRequest(`/api/members/${manager.membershipId}`, { method: "DELETE", cookie }),
      { params: Promise.resolve({ membershipId: manager.membershipId }) },
    );
    expect(response.status).toBeLessThan(300);
    expect((await (await get(cookie, id)).json()).data.assignee).toBeNull();
    expect((await TaskModel.findById(id).lean())!.assignedMembershipId).toBeUndefined();
  });

  it("never shows or changes another wedding's tasks", async () => {
    const a = await withWedding("Princi");
    const b = await withWedding("Riya");
    const id = await createdId(b.cookie, { title: "Their task" });

    expect((await get(a.cookie, id)).status).toBe(404);
    expect((await patch(a.cookie, id, { title: "Hijacked" })).status).toBe(404);
    expect((await remove(a.cookie, id)).status).toBe(404);
    expect(await titles(a.cookie)).toEqual([]);
    expect((await TaskModel.findById(id).lean())!.title).toBe("Their task");
  });

  it("needs a session, a wedding, a valid id and a same-origin write", async () => {
    const { cookie } = await withWedding();
    expect((await list(undefined)).status).toBe(401);
    expect((await create(undefined, { title: "x" })).status).toBe(401);
    expect((await create(cookie, { title: "x" }, "https://evil.example")).status).toBe(403);
    expect((await get(cookie, "nope")).status).toBe(400);
    expect((await get(cookie, new Types.ObjectId().toString())).status).toBe(404);
    expect((await list(await signup())).status).toBe(404);
  });
});
