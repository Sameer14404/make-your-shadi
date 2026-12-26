import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EmailMessage } from "@/server/email/email-service";

const sent: EmailMessage[] = [];
const emailBehaviour = { failFor: new Set<string>() };
vi.mock("@/server/email", () => ({
  getEmailService: () => ({
    send: async (message: EmailMessage) => {
      if (emailBehaviour.failFor.has(message.to)) throw new Error("provider down");
      sent.push(message);
      return { providerMessageId: `msg-${sent.length}` };
    },
  }),
}));
// `after` needs a live request; tests run the worker themselves.
const afterCalls: Array<() => Promise<unknown>> = [];
vi.mock("@/server/http/after-response", () => ({
  afterResponse: (work: () => Promise<unknown>) => afterCalls.push(work),
}));

import { EventModel } from "@/modules/events/model";
import { EmailJobModel, EmailUsageModel } from "@/modules/guest-emails/model";
import { DAILY_EMAIL_LIMIT, MAX_ATTEMPTS } from "@/modules/guest-emails/schemas";
import { processEmailJobs } from "@/modules/guest-emails/service";
import { GuestModel } from "@/modules/guests/model";
import { MembershipModel } from "@/modules/memberships/model";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as batchGet } from "../email-batches/[batchId]/route";
import { POST as retryPost } from "../email-batches/[batchId]/retry-failed/route";
import { GET as latestGet } from "../email-batches/latest/route";
import { GET as cronGet, POST as cronPost } from "../internal/jobs/email/route";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { PATCH as weddingPatch, POST as createWedding } from "../wedding/route";
import { DELETE as guestDelete } from "./[guestId]/route";
import { POST as sendOnePost } from "./[guestId]/send-invitation/route";
import { POST as remindOnePost } from "./[guestId]/send-reminder/route";
import { POST as sendAllPost } from "./actions/send-invitations/route";
import { POST as remindAllPost } from "./actions/send-reminders/route";
import { GET as previewGet } from "./email-preview/route";
import { GET as summaryGet } from "./email-summary/route";
import { POST as createPost } from "./route";

setupTestDatabase();

beforeEach(() => {
  sent.length = 0;
  afterCalls.length = 0;
  emailBehaviour.failFor.clear();
});

let count = 0;
async function signup(name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `ge${count}@example.com`, password: "strong-password" },
      ip: `10.7.${Math.floor(count / 200)}.${count % 200}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return { cookie: cookieFrom(response), email: `ge${count}@example.com` };
}

async function withWedding() {
  const admin = await signup("Akshay");
  const response = await createWedding(
    apiRequest("/api/wedding", {
      body: {
        brideName: "Princi",
        groomName: "Akshay",
        weddingDate: "2099-02-14",
        location: { formattedAddress: "Dehradun, Uttarakhand" },
      },
      cookie: admin.cookie,
    }),
    {},
  );
  expect(response.status).toBe(201);
  const { data } = await response.json();
  return { ...admin, weddingId: new Types.ObjectId(data.id as string) };
}

async function addManager(weddingId: Types.ObjectId) {
  const manager = await signup("Rahul");
  const me = await (
    await meGet(apiRequest("/api/auth/me", { method: "GET", cookie: manager.cookie }), {})
  ).json();
  await MembershipModel.create({
    userId: new Types.ObjectId(me.data.user.id as string),
    weddingId,
    role: "MANAGER",
    joinedAt: new Date(),
  });
  return manager;
}

async function addGuest(cookie: string, body: Record<string, unknown>) {
  const response = await createPost(apiRequest("/api/guests", { body, cookie }), {});
  expect(response.status).toBe(201);
  return (await response.json()).data.id as string;
}

const gctx = (guestId: string) => ({ params: Promise.resolve({ guestId }) });
const bctx = (batchId: string) => ({ params: Promise.resolve({ batchId }) });
const sendOne = (cookie: string, id: string, body: unknown = {}) =>
  sendOnePost(apiRequest(`/api/guests/${id}/send-invitation`, { body, cookie }), gctx(id));
const remindOne = (cookie: string, id: string) =>
  remindOnePost(apiRequest(`/api/guests/${id}/send-reminder`, { body: {}, cookie }), gctx(id));
const sendAll = (cookie: string, body: unknown) =>
  sendAllPost(apiRequest("/api/guests/actions/send-invitations", { body, cookie }), {});
const remindAll = (cookie: string, body: unknown) =>
  remindAllPost(apiRequest("/api/guests/actions/send-reminders", { body, cookie }), {});
const summary = async (cookie: string) =>
  (
    await (
      await summaryGet(apiRequest("/api/guests/email-summary", { method: "GET", cookie }), {})
    ).json()
  ).data;
const batch = (cookie: string, id: string) =>
  batchGet(apiRequest(`/api/email-batches/${id}`, { method: "GET", cookie }), bctx(id));
const cron = (secret?: string, method: "GET" | "POST" = "POST") => {
  const request = new Request("http://localhost:3000/api/internal/jobs/email", {
    method,
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });
  return method === "GET" ? cronGet(request, {}) : cronPost(request, {});
};

describe("single guest emails", () => {
  it("emails an invitation now with the guest's link, events and the sender as Reply-To", async () => {
    const { cookie, email, weddingId } = await withWedding();
    const haldi = await EventModel.create({
      weddingId,
      name: "Haldi",
      startsAt: new Date("2099-02-12T04:30:00Z"),
    });
    const id = await addGuest(cookie, {
      name: "Ananya Iyer",
      email: "ananya@example.com",
      invitedEventIds: [haldi._id.toString()],
    });

    const response = await sendOne(cookie, id, { note: "  See you at the Sangeet!  " });
    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
    const [message] = sent;
    expect(message!.to).toBe("ananya@example.com");
    expect(message!.replyTo).toBe(email);
    expect(message!.subject).toBe("You're invited: Akshay & Princi · 14 Feb 2099");
    expect(message!.text).toContain("Dear Ananya,");
    expect(message!.text).toContain("Haldi · Thu 12 Feb, 10:00 AM");
    expect(message!.text).toContain('"See you at the Sangeet!"');
    expect(message!.text).toMatch(/http:\/\/localhost:3000\/invite\/[A-Za-z0-9_-]{43}/);

    const guest = await GuestModel.findById(id).lean();
    expect(guest!.invitationSentAt).toBeInstanceOf(Date);
    // Resending is allowed.
    expect((await sendOne(cookie, id)).status).toBe(200);
    expect(sent).toHaveLength(2);
  });

  it("escapes the couple's and guest's text in the HTML", async () => {
    const { cookie } = await withWedding();
    const id = await addGuest(cookie, { name: "<b>Eve</b>", email: "eve@example.com" });
    await sendOne(cookie, id, { note: "<script>x</script>" });
    expect(sent[0]!.html).not.toContain("<script>x");
    expect(sent[0]!.html).toContain("&lt;script&gt;x");
    expect(sent[0]!.html).toContain("Dear &lt;b&gt;Eve&lt;/b&gt;,");
  });

  it("refuses guests without an email, and reminders for guests who replied", async () => {
    const { cookie } = await withWedding();
    const noEmail = await addGuest(cookie, { name: "Kabir Singh" });
    const res = await sendOne(cookie, noEmail);
    expect(res.status).toBe(400);
    expect((await res.json()).error.details.email).toBeDefined();

    const replied = await addGuest(cookie, { name: "Meera", email: "meera@example.com" });
    await GuestModel.updateOne({ _id: replied }, { rsvpStatus: "NOT_ATTENDING" });
    expect((await remindOne(cookie, replied)).status).toBe(409);
    expect(sent).toHaveLength(0);
  });

  it("sends a reminder, counts it, and mentions the RSVP-by date when set", async () => {
    const { cookie } = await withWedding();
    await weddingPatch(
      apiRequest("/api/wedding", { method: "PATCH", body: { rsvpBy: "2099-02-01" }, cookie }),
      {},
    );
    const id = await addGuest(cookie, { name: "Vikram Rao", email: "vikram@example.com" });
    expect((await remindOne(cookie, id)).status).toBe(200);
    expect(sent[0]!.subject).toBe("Reminder: please reply for Akshay & Princi's wedding");
    expect(sent[0]!.text).toContain("Please let us know by 1 February 2099 if you can join us.");
    const guest = await GuestModel.findById(id).lean();
    expect(guest!.reminderCount).toBe(1);
    expect(guest!.lastReminderSentAt).toBeInstanceOf(Date);
  });

  it("marks the guest failed when the provider fails", async () => {
    const { cookie } = await withWedding();
    const id = await addGuest(cookie, { name: "Sana", email: "sana@example.com" });
    emailBehaviour.failFor.add("sana@example.com");
    expect((await sendOne(cookie, id)).status).toBe(500);
    const guest = await GuestModel.findById(id).lean();
    expect(guest!.emailFailedAt).toBeInstanceOf(Date);
    expect(guest!.invitationSentAt).toBeUndefined();
  });

  it("stops at the daily email limit", async () => {
    const { cookie } = await withWedding();
    const id = await addGuest(cookie, { name: "Rohan", email: "rohan@example.com" });
    await EmailUsageModel.create({
      day: new Date().toISOString().slice(0, 10),
      count: DAILY_EMAIL_LIMIT,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    const response = await sendOne(cookie, id);
    expect(response.status).toBe(429);
    expect(sent).toHaveLength(0);
    expect((await summary(cookie)).dailyLimitReached).toBe(true);
  });

  it("lets Managers send too", async () => {
    const { cookie, weddingId } = await withWedding();
    const manager = await addManager(weddingId);
    const id = await addGuest(cookie, { name: "Rohan", email: "rohan@example.com" });
    expect((await sendOne(manager.cookie, id)).status).toBe(200);
    expect(sent[0]!.replyTo).toBe(manager.email);
  });

  it("returns 404 for another wedding's guest and 400 for a malformed id", async () => {
    const a = await withWedding();
    const b = await withWedding();
    const id = await addGuest(b.cookie, { name: "Other", email: "other@example.com" });
    expect((await sendOne(a.cookie, id)).status).toBe(404);
    expect((await remindOne(a.cookie, id)).status).toBe(404);
    expect((await sendOne(a.cookie, "nope")).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});

describe("bulk guest emails", () => {
  it("queues everyone not yet invited, skips guests without email, and sends from the worker", async () => {
    const { cookie } = await withWedding();
    const a = await addGuest(cookie, { name: "Ananya", email: "ananya@example.com" });
    await addGuest(cookie, { name: "Vikram", email: "vikram@example.com" });
    await addGuest(cookie, { name: "Kabir" });
    const already = await addGuest(cookie, { name: "Rohan", email: "rohan@example.com" });
    await sendOne(cookie, already);
    sent.length = 0;

    expect(await summary(cookie)).toMatchObject({
      totalGuests: 4,
      emailed: 1,
      notSent: 2,
      noEmail: 1,
      pendingWithEmail: 3,
    });

    const response = await sendAll(cookie, { scope: "ALL_UNSENT", note: "Hello!" });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toMatchObject({ jobsCreated: 2, skippedNoEmail: 1 });
    expect(afterCalls).toHaveLength(1);

    // A second bulk send waits for the first.
    expect((await sendAll(cookie, { scope: "ALL_UNSENT" })).status).toBe(409);

    const before = await (await batch(cookie, data.batchId)).json();
    expect(before.data).toMatchObject({
      total: 2,
      pending: 2,
      done: false,
      type: "GUEST_INVITATION",
    });

    await afterCalls[0]!();
    expect(sent.map((m) => m.to).sort()).toEqual(["ananya@example.com", "vikram@example.com"]);
    expect(sent[0]!.idempotencyKey).toMatch(/^GUEST_INVITATION:/);
    expect(sent[0]!.text).toContain('"Hello!"');

    const after = await (await batch(cookie, data.batchId)).json();
    expect(after.data).toMatchObject({ total: 2, sent: 2, done: true });
    const latest = await (
      await latestGet(apiRequest("/api/email-batches/latest", { method: "GET", cookie }), {})
    ).json();
    expect(latest.data.batchId).toBe(data.batchId);
    expect((await GuestModel.findById(a).lean())!.invitationSentAt).toBeInstanceOf(Date);
  });

  it("sends selected guests only from this wedding", async () => {
    const a = await withWedding();
    const b = await withWedding();
    const mine = await addGuest(a.cookie, { name: "Mine", email: "mine@example.com" });
    const theirs = await addGuest(b.cookie, { name: "Theirs", email: "theirs@example.com" });

    expect((await sendAll(a.cookie, { scope: "SELECTED", guestIds: [theirs] })).status).toBe(404);
    const response = await sendAll(a.cookie, { scope: "SELECTED", guestIds: [mine, theirs] });
    expect((await response.json()).data.jobsCreated).toBe(1);
    await processEmailJobs();
    expect(sent.map((m) => m.to)).toEqual(["mine@example.com"]);

    // Batches are private to their wedding.
    const job = await EmailJobModel.findOne({}).lean();
    expect((await batch(b.cookie, job!.batchId)).status).toBe(404);
    expect((await batch(a.cookie, "not-a-batch")).status).toBe(400);
  });

  it("validates the request strictly", async () => {
    const { cookie } = await withWedding();
    expect((await sendAll(cookie, { scope: "EVERYONE" })).status).toBe(400);
    expect((await sendAll(cookie, { scope: "SELECTED", guestIds: [] })).status).toBe(400);
    expect((await sendAll(cookie, { scope: "ALL_UNSENT", weddingId: "x" })).status).toBe(400);
    expect((await sendAll(cookie, { scope: "ALL_UNSENT", note: "x".repeat(301) })).status).toBe(
      400,
    );
  });

  it("reminds pending guests, skipping recent reminders and guests who replied meanwhile", async () => {
    const { cookie } = await withWedding();
    const recent = await addGuest(cookie, { name: "Ananya", email: "ananya@example.com" });
    await remindOne(cookie, recent);
    const later = await addGuest(cookie, { name: "Vikram", email: "vikram@example.com" });
    await addGuest(cookie, { name: "Kabir" });
    const replied = await addGuest(cookie, { name: "Meera", email: "meera@example.com" });
    sent.length = 0;

    expect((await summary(cookie)).remindedRecently).toBe(1);
    const response = await remindAll(cookie, { scope: "ALL_PENDING_RSVP" });
    expect((await response.json()).data).toMatchObject({
      jobsCreated: 2,
      skippedNoEmail: 1,
      skippedRecentlyReminded: 1,
    });
    // Meera replies before the worker runs: her reminder is cancelled.
    await GuestModel.updateOne({ _id: replied }, { rsvpStatus: "ATTENDING", attendingCount: 1 });
    const result = await processEmailJobs();
    expect(result).toMatchObject({ sent: 1, cancelled: 1 });
    expect(sent.map((m) => m.to)).toEqual(["vikram@example.com"]);
    expect((await GuestModel.findById(later).lean())!.reminderCount).toBe(1);
  });

  it("sends at most 50 per run and stops at the daily limit, continuing later", async () => {
    const { cookie, weddingId } = await withWedding();
    await GuestModel.insertMany(
      Array.from({ length: 60 }, (_, i) => ({
        weddingId,
        name: `Guest ${i}`,
        email: `g${i}@example.com`,
        emailNormalized: `g${i}@example.com`,
        invitationToken: `t${i}`.padEnd(43, "x"),
      })),
    );
    await sendAll(cookie, { scope: "ALL_UNSENT" });
    expect((await processEmailJobs()).sent).toBe(50);
    expect(await EmailJobModel.countDocuments({ status: "PENDING" })).toBe(10);

    await EmailUsageModel.updateOne({}, { $set: { count: DAILY_EMAIL_LIMIT - 3 } });
    const result = await processEmailJobs();
    expect(result).toMatchObject({ sent: 3, dailyLimitReached: true });
    expect(await EmailJobModel.countDocuments({ status: "PENDING" })).toBe(7);
    const status = await (
      await latestGet(apiRequest("/api/email-batches/latest", { method: "GET", cookie }), {})
    ).json();
    expect(status.data).toMatchObject({ pending: 7, dailyLimitReached: true });
  });

  it("retries failures, marks the guest failed after the last attempt, and can retry the batch", async () => {
    const { cookie } = await withWedding();
    const id = await addGuest(cookie, { name: "Sana", email: "sana@example.com" });
    emailBehaviour.failFor.add("sana@example.com");
    const { data } = await (await sendAll(cookie, { scope: "ALL_UNSENT" })).json();

    let at = new Date();
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const now = at;
      await processEmailJobs({ now: () => now });
      at = new Date(at.getTime() + 11 * 60_000);
    }
    const job = await EmailJobModel.findOne({}).lean();
    expect(job).toMatchObject({
      status: "FAILED",
      attempts: MAX_ATTEMPTS,
      lastError: "SEND_FAILED",
    });
    expect((await GuestModel.findById(id).lean())!.emailFailedAt).toBeInstanceOf(Date);

    emailBehaviour.failFor.clear();
    const retry = await retryPost(
      apiRequest(`/api/email-batches/${data.batchId}/retry-failed`, { body: {}, cookie }),
      bctx(data.batchId),
    );
    expect((await retry.json()).data.retried).toBe(1);
    await processEmailJobs();
    expect(sent).toHaveLength(1);
    expect((await GuestModel.findById(id).lean())!.emailFailedAt).toBeUndefined();
  });

  it("cancels queued emails when the guest is deleted", async () => {
    const { cookie } = await withWedding();
    const id = await addGuest(cookie, { name: "Rohan", email: "rohan@example.com" });
    await sendAll(cookie, { scope: "ALL_UNSENT" });
    await guestDelete(apiRequest(`/api/guests/${id}`, { method: "DELETE", cookie }), gctx(id));
    expect((await EmailJobModel.findOne({}).lean())!.status).toBe("CANCELLED");
    await processEmailJobs();
    expect(sent).toHaveLength(0);
  });

  it("re-claims a job stuck in PROCESSING", async () => {
    const { cookie } = await withWedding();
    await addGuest(cookie, { name: "Rohan", email: "rohan@example.com" });
    await sendAll(cookie, { scope: "ALL_UNSENT" });
    await EmailJobModel.updateOne(
      {},
      {
        $set: {
          status: "PROCESSING",
          lockedAt: new Date(Date.now() - 15 * 60_000),
          lockId: "dead",
        },
      },
    );
    expect((await processEmailJobs()).sent).toBe(1);
  });

  it("gives up on a job that keeps getting stuck", async () => {
    const { cookie } = await withWedding();
    const id = await addGuest(cookie, { name: "Rohan", email: "rohan@example.com" });
    await sendAll(cookie, { scope: "ALL_UNSENT" });
    await EmailJobModel.updateOne(
      {},
      {
        $set: {
          status: "PROCESSING",
          attempts: MAX_ATTEMPTS,
          lockedAt: new Date(Date.now() - 15 * 60_000),
          lockId: "dead",
        },
      },
    );
    expect(await processEmailJobs()).toMatchObject({ sent: 0, failed: 1 });
    expect((await EmailJobModel.findOne({}).lean())!.status).toBe("FAILED");
    expect((await GuestModel.findById(id).lean())!.emailFailedAt).toBeInstanceOf(Date);
    expect(sent).toHaveLength(0);
  });

  it("previews the emails for the team", async () => {
    const { cookie } = await withWedding();
    const response = await previewGet(
      apiRequest("/api/guests/email-preview?type=REMINDER", { method: "GET", cookie }),
      {},
    );
    const { data } = await response.json();
    expect(data.subject).toBe("Reminder: please reply for Akshay & Princi's wedding");
    expect(data.html).toContain("Dear Guest,");
  });
});

describe("email worker endpoint", () => {
  it("needs the CRON_SECRET bearer token", async () => {
    const { cookie } = await withWedding();
    await addGuest(cookie, { name: "Rohan", email: "rohan@example.com" });
    await sendAll(cookie, { scope: "ALL_UNSENT" });

    process.env.CRON_SECRET = "cron-secret-0123456789-abcdefghijkl";
    const { resetServerEnvCache } = await import("@/config/env");
    resetServerEnvCache();
    try {
      expect((await cron()).status).toBe(401);
      expect((await cron("wrong")).status).toBe(401);
      expect(sent).toHaveLength(0);
      const response = await cron("cron-secret-0123456789-abcdefghijkl", "GET");
      expect(response.status).toBe(200);
      expect((await response.json()).data.sent).toBe(1);
    } finally {
      delete process.env.CRON_SECRET;
      resetServerEnvCache();
    }
  });
});
