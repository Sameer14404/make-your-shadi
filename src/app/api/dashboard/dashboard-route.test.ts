import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { getDashboard } from "@/modules/dashboard/service";
import { EventModel } from "@/modules/events/model";
import { ExpenseModel } from "@/modules/expenses/model";
import { GuestModel } from "@/modules/guests/model";
import { TaskModel } from "@/modules/tasks/model";
import { MembershipModel } from "@/modules/memberships/model";
import { WeddingModel } from "@/modules/weddings/model";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { POST as createWedding } from "../wedding/route";
import { GET as dashboardGet } from "./route";

setupTestDatabase();

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `dash${count}@example.com`, password: "strong-password" },
      ip: `10.3.${Math.floor(count / 200)}.${count % 200}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function userIdOf(cookie: string) {
  const me = await (await meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {})).json();
  return new Types.ObjectId(me.data.user.id as string);
}

async function coupleWithWedding(brideName = "Princi", weddingDate = "2099-02-14") {
  const cookie = await signup("Akshay Saini");
  const response = await createWedding(
    apiRequest("/api/wedding", {
      body: {
        brideName,
        groomName: "Akshay",
        weddingDate,
        location: {
          formattedAddress: "Dehradun, Uttarakhand",
          city: "Dehradun",
          state: "Uttarakhand",
        },
      },
      cookie,
    }),
    {},
  );
  expect(response.status).toBe(201);
  const { data } = await response.json();
  return { cookie, weddingId: new Types.ObjectId(data.id as string) };
}

const dashboard = (cookie?: string) =>
  dashboardGet(apiRequest("/api/dashboard", { method: "GET", cookie }), {});

describe("GET /api/dashboard", () => {
  it("shows the real wedding, countdown and members, and labels the rest as samples", async () => {
    const { cookie } = await coupleWithWedding();
    const response = await dashboard(cookie);
    expect(response.status).toBe(200);
    const { data } = await response.json();

    expect(data.role).toBe("ADMIN");
    expect(data.wedding).toMatchObject({
      brideName: "Princi",
      groomName: "Akshay",
      place: "Dehradun, Uttarakhand",
    });
    expect(data.countdown.weddingDate).toBe("2099-02-14");
    expect(data.countdown.daysRemaining).toBeGreaterThan(0);
    expect(data.members.count).toBe(1);
    expect(data.members.preview[0]).toMatchObject({ name: "Akshay Saini", role: "ADMIN" });

    // Not built yet: always flagged, so the page can't present them as real.
    expect(data.sample).toEqual({
      summary: true,
      guestSummary: true,
      taskSummary: true,
      upcomingEvents: true,
      upcomingTasks: true,
      upcomingPayments: true,
    });
    expect(data.summary.totalExpensePaise).toSatisfy(Number.isInteger);
    expect(data.upcomingEvents.map((e: { date: string }) => e.date)).toContain("2099-02-14");
  });

  it("counts the days in the wedding's time zone", async () => {
    const { cookie, weddingId } = await coupleWithWedding("Princi", "2099-01-02");
    await WeddingModel.updateOne({ _id: weddingId }, { $set: { timeZone: "Asia/Kolkata" } });
    const user = {
      id: (await userIdOf(cookie)).toString(),
      name: "Akshay Saini",
      email: "x@example.com",
    };
    // 20:00 UTC on 1 Jan is already 2 Jan in India.
    const view = await getDashboard(user as never, new Date("2099-01-01T20:00:00Z"));
    expect(view.countdown).toEqual({
      weddingDate: "2099-01-02",
      today: "2099-01-02",
      daysRemaining: 0,
    });
  });

  it("is the same for Managers, and never shows another wedding's members", async () => {
    const a = await coupleWithWedding("Princi");
    const b = await coupleWithWedding("Riya");
    const manager = await signup("Rahul Verma");
    await MembershipModel.create({
      userId: await userIdOf(manager),
      weddingId: a.weddingId,
      role: "MANAGER",
      joinedAt: new Date(),
    });

    const asManager = (await (await dashboard(manager)).json()).data;
    expect(asManager.role).toBe("MANAGER");
    expect(asManager.wedding.brideName).toBe("Princi");
    expect(asManager.members.count).toBe(2);

    const asB = (await (await dashboard(b.cookie)).json()).data;
    expect(asB.wedding.brideName).toBe("Riya");
    expect(asB.members.count).toBe(1);
    expect(asB.members.preview.map((m: { name: string }) => m.name)).not.toContain("Rahul Verma");
  });

  it("needs a session and a wedding", async () => {
    expect((await dashboard()).status).toBe(401);
    const noWedding = await signup();
    const response = await dashboard(noWedding);
    expect(response.status).toBe(404);
  });

  it("ignores a wedding id sent by the client", async () => {
    const a = await coupleWithWedding("Princi");
    const b = await coupleWithWedding("Riya");
    const response = await dashboardGet(
      apiRequest(`/api/dashboard?weddingId=${b.weddingId.toString()}`, {
        method: "GET",
        cookie: a.cookie,
      }),
      {},
    );
    expect((await response.json()).data.wedding.brideName).toBe("Princi");
  });

  it("shows the wedding's own upcoming events once it has any", async () => {
    const { cookie, weddingId } = await coupleWithWedding();
    await WeddingModel.updateOne({ _id: weddingId }, { $set: { timeZone: "Asia/Kolkata" } });
    const other = await coupleWithWedding("Riya");
    await EventModel.create([
      { weddingId, name: "Reception", startsAt: new Date("2099-02-15T13:30:00Z") },
      {
        weddingId,
        name: "Mehendi",
        startsAt: new Date("2099-02-12T05:30:00Z"),
        venueName: "Courtyard",
      },
      { weddingId, name: "Roka", startsAt: new Date("2020-01-01T06:00:00Z") },
      {
        weddingId,
        name: "Cancelled cocktail",
        startsAt: new Date("2099-02-13T14:00:00Z"),
        archivedAt: new Date(),
      },
      {
        weddingId: other.weddingId,
        name: "Their haldi",
        startsAt: new Date("2099-02-11T05:00:00Z"),
      },
    ]);

    const { data } = await (await dashboard(cookie)).json();
    expect(data.sample.upcomingEvents).toBe(false);
    expect(data.summary.events).toBe(3); // past counts, archived doesn't
    expect(data.upcomingEvents).toEqual([
      expect.objectContaining({
        name: "Mehendi",
        date: "2099-02-12",
        time: "11:00",
        venue: "Courtyard",
        guestCount: null,
      }),
      expect.objectContaining({ name: "Reception", venue: null }),
    ]);

    // The other wedding still has only its own event.
    const theirs = await (await dashboard(other.cookie)).json();
    expect(theirs.data.upcomingEvents.map((e: { name: string }) => e.name)).toEqual([
      "Their haldi",
    ]);
  });

  it("shows the wedding's own guests and RSVPs once it has any", async () => {
    const { cookie, weddingId } = await coupleWithWedding();
    const other = await coupleWithWedding("Riya");
    const eventId = (
      await EventModel.create({
        weddingId,
        name: "Sangeet",
        startsAt: new Date("2099-02-13T13:30:00Z"),
      })
    )._id;
    const token = () => new Types.ObjectId().toString().padEnd(43, "x");
    await GuestModel.create([
      {
        weddingId,
        name: "A",
        maxGuests: 4,
        invitedEventIds: [eventId],
        invitationToken: token(),
        rsvpStatus: "ATTENDING",
        attendingCount: 3,
      },
      { weddingId, name: "B", maxGuests: 2, invitedEventIds: [eventId], invitationToken: token() },
      {
        weddingId,
        name: "C",
        invitationToken: token(),
        rsvpStatus: "NOT_ATTENDING",
        attendingCount: 0,
      },
      { weddingId: other.weddingId, name: "Theirs", invitationToken: token() },
    ]);
    const { data } = await (await dashboard(cookie)).json();
    expect(data.sample).toMatchObject({ guestSummary: false, summary: true });
    expect(data.summary.guests).toBe(3);
    expect(data.summary.rsvps).toEqual({ pending: 1, attending: 1, notAttending: 1 });
    expect(data.upcomingEvents[0]).toMatchObject({ name: "Sangeet", guestCount: 6 });
  });

  it("shows the wedding's own expense total once it has any", async () => {
    const { cookie, weddingId } = await coupleWithWedding();
    const other = await coupleWithWedding("Riya");
    const admin = await MembershipModel.findOne({ weddingId }).lean();
    const otherAdmin = await MembershipModel.findOne({ weddingId: other.weddingId }).lean();
    const expense = { title: "Advance", expenseDate: "2099-01-12", category: "VENUE" as const };
    await ExpenseModel.create([
      { ...expense, weddingId, amountPaise: 60_000_000, createdByMembershipId: admin!._id },
      { ...expense, weddingId, amountPaise: 50, createdByMembershipId: admin!._id },
      {
        ...expense,
        weddingId: other.weddingId,
        amountPaise: 999,
        createdByMembershipId: otherAdmin!._id,
      },
    ]);

    const { data } = await (await dashboard(cookie)).json();
    expect(data.sample).toMatchObject({ summary: false, upcomingPayments: true });
    expect(data.summary).toMatchObject({ totalExpensePaise: 60_000_050, expenseEntries: 2 });
  });

  it("shows the wedding's own tasks once it has any", async () => {
    const { cookie, weddingId } = await coupleWithWedding();
    await WeddingModel.updateOne({ _id: weddingId }, { $set: { timeZone: "Asia/Kolkata" } });
    const other = await coupleWithWedding("Riya");
    const admin = await MembershipModel.findOne({ weddingId }).lean();
    const eventId = (
      await EventModel.create({
        weddingId,
        name: "Haldi",
        startsAt: new Date("2099-02-12T04:30:00Z"),
      })
    )._id;
    await TaskModel.create([
      { weddingId, title: "No date" },
      { weddingId, title: "Done", status: "COMPLETED", completedAt: new Date() },
      {
        weddingId,
        title: "Marigolds",
        eventId,
        assignedMembershipId: admin!._id,
        dueDate: new Date("2099-02-09T18:30:00Z"), // 10 Feb in India
      },
      { weddingId: other.weddingId, title: "Their task" },
    ]);

    const { data } = await (await dashboard(cookie)).json();
    expect(data.sample).toMatchObject({ taskSummary: false, upcomingTasks: false, summary: true });
    expect(data.summary.tasks).toMatchObject({ total: 3, completed: 1 });
    expect(data.upcomingTasks).toEqual([
      expect.objectContaining({
        title: "Marigolds",
        eventName: "Haldi",
        assigneeName: "Akshay Saini",
        dueDate: "2099-02-10",
        status: "TODO",
      }),
      expect.objectContaining({
        title: "No date",
        dueDate: null,
        eventName: null,
        assigneeName: null,
      }),
    ]);

    const theirs = await (await dashboard(other.cookie)).json();
    expect(theirs.data.upcomingTasks.map((t: { title: string }) => t.title)).toEqual([
      "Their task",
    ]);
  });
});
