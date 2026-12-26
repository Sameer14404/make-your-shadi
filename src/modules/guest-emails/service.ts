import "server-only";

import { randomUUID } from "node:crypto";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import { findWeddingEventsByIds, listWeddingEvents } from "@/modules/events/repository";
import { invitationUrl } from "@/modules/guests/service";
import type { GuestDocument } from "@/modules/guests/model";
import { findWeddingById } from "@/modules/weddings/repository";
import type { WeddingDocument } from "@/modules/weddings/model";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { getEmailService } from "@/server/email";
import { AppError } from "@/server/http/app-error";
import { logger } from "@/server/logging/logger";

import type { EmailJobDocument } from "./model";
import {
  batchCounts,
  cancelGuestJobs,
  claimNextJob,
  dailyLimitReached,
  emailAudienceCounts,
  failJob,
  findAudience,
  findGuestForEmail,
  finishJob,
  hasActiveJobs,
  insertJobs,
  latestBatchId,
  markGuestEmailFailed,
  markGuestEmailed,
  newBatchId,
  releaseDailyEmail,
  reserveDailyEmail,
  retryFailedJobs,
  unclaimJob,
  type GuestAudience,
} from "./repository";
import {
  ALREADY_SENDING_MESSAGE,
  DAILY_LIMIT_MESSAGE,
  EMAILS_PER_RUN,
  MAX_ATTEMPTS,
  REMINDER_COOLDOWN_HOURS,
  type BulkSendResult,
  type EmailBatchStatus,
  type EmailJobType,
  type GuestEmailSummary,
} from "./schemas";
import { guestInvitationEmail, rsvpReminderEmail, type RenderedEmail } from "./templates";

/**
 * Email invitations and RSVP reminders (PRD 9.12–9.13, API_DESIGN §46–49,
 * DATABASE_DESIGN §66–75, DECISIONS #38). Admins and Managers have the same
 * rights. The wedding always comes from the membership; another wedding's
 * guest or batch is a 404.
 */

type Current = { weddingId: Types.ObjectId; wedding: WeddingDocument };

async function currentOf(user: PublicUser): Promise<Current> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return { weddingId: new Types.ObjectId(current.wedding._id), wedding: current.wedding };
}

const guestNotFound = () => new AppError("NOT_FOUND", "Guest not found");
const noEmail = () =>
  new AppError("VALIDATION_ERROR", "This guest has no email address. Add one first.", {
    details: { email: "Add an email address to send this." },
  });
const dailyLimit = () => new AppError("RATE_LIMITED", DAILY_LIMIT_MESSAGE);
const cooldownStart = (now: Date) => new Date(now.getTime() - REMINDER_COOLDOWN_HOURS * 3_600_000);

const cityOf = (wedding: WeddingDocument) =>
  wedding.location?.city || wedding.location?.formattedAddress?.split(",")[0]?.trim() || null;

/** Builds the email a guest receives, from the live guest, wedding and events. */
async function renderFor(
  type: EmailJobType,
  wedding: WeddingDocument,
  guest: GuestDocument,
  note: string | null,
): Promise<RenderedEmail> {
  const events = (
    await findWeddingEventsByIds(new Types.ObjectId(wedding._id), guest.invitedEventIds)
  )
    .filter((event) => !event.archivedAt)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map((event) => ({ name: event.name, startsAt: event.startsAt }));
  const input = {
    guestName: guest.name,
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    weddingDate: wedding.weddingDate,
    city: cityOf(wedding),
    timeZone: wedding.timeZone,
    events,
    link: invitationUrl(guest.invitationToken!),
    note,
    rsvpBy: wedding.rsvpBy ?? null,
  };
  return type === "GUEST_INVITATION" ? guestInvitationEmail(input) : rsvpReminderEmail(input);
}

/* ---------- Summary and preview ---------- */

/** GET /api/guests/email-summary: counts for the strip and the send dialogs. */
export async function getEmailSummary(
  user: PublicUser,
  now = new Date(),
): Promise<GuestEmailSummary> {
  const { weddingId } = await currentOf(user);
  const [counts, limit] = await Promise.all([
    emailAudienceCounts(weddingId, cooldownStart(now)),
    dailyLimitReached(now),
  ]);
  return { ...counts, dailyLimitReached: limit };
}

/** GET /api/guests/email-preview: the email as a guest sees it, with sample details. */
export async function getEmailPreview(
  user: PublicUser,
  type: "INVITATION" | "REMINDER",
): Promise<{ subject: string; html: string }> {
  const { weddingId, wedding } = await currentOf(user);
  const events = (await listWeddingEvents(weddingId, { includeArchived: false }))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map((event) => ({ name: event.name, startsAt: event.startsAt }));
  const input = {
    guestName: "Guest",
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    weddingDate: wedding.weddingDate,
    city: cityOf(wedding),
    timeZone: wedding.timeZone,
    events,
    link: invitationUrl("your-personal-link"),
    note: null,
    rsvpBy: wedding.rsvpBy ?? null,
  };
  const email = type === "INVITATION" ? guestInvitationEmail(input) : rsvpReminderEmail(input);
  return { subject: email.subject, html: email.html };
}

/* ---------- Single sends (immediate) ---------- */

async function sendNow(
  user: PublicUser,
  guestId: Types.ObjectId,
  type: EmailJobType,
  note: string | null,
  now: Date,
): Promise<void> {
  const { weddingId, wedding } = await currentOf(user);
  const guest = await findGuestForEmail(guestId, weddingId);
  if (!guest) throw guestNotFound();
  if (!guest.emailNormalized || !guest.email) throw noEmail();
  if (type === "RSVP_REMINDER" && guest.rsvpStatus !== "PENDING") {
    throw new AppError("CONFLICT", "This guest has already replied, so no reminder is needed.");
  }
  if (!(await reserveDailyEmail(now))) throw dailyLimit();

  const email = await renderFor(type, wedding, guest, note);
  try {
    await getEmailService().send({
      to: guest.email,
      ...email,
      replyTo: user.email,
      category: type === "GUEST_INVITATION" ? "guest-invitation" : "rsvp-reminder",
    });
  } catch (error) {
    await markGuestEmailFailed(guestId, weddingId, now);
    throw error;
  }
  await markGuestEmailed(guestId, weddingId, type, now);
}

/** POST /api/guests/:guestId/send-invitation (API_DESIGN §46). Resending is allowed. */
export function sendInvitation(
  user: PublicUser,
  guestId: Types.ObjectId,
  note: string | null,
  now = new Date(),
) {
  return sendNow(user, guestId, "GUEST_INVITATION", note, now);
}

/** POST /api/guests/:guestId/send-reminder (API_DESIGN §48). Pending guests only. */
export function sendReminder(user: PublicUser, guestId: Types.ObjectId, now = new Date()) {
  return sendNow(user, guestId, "RSVP_REMINDER", null, now);
}

/* ---------- Bulk sends (email jobs) ---------- */

async function enqueue(
  user: PublicUser,
  type: EmailJobType,
  audience: GuestAudience,
  note: string | null,
  now: Date,
): Promise<BulkSendResult> {
  const { weddingId } = await currentOf(user);
  if (await hasActiveJobs(weddingId)) throw new AppError("CONFLICT", ALREADY_SENDING_MESSAGE);

  const found = await findAudience(weddingId, audience);
  if (audience.kind === "SELECTED" && found.found === 0) throw guestNotFound();

  const batchId = newBatchId();
  const jobsCreated = await insertJobs(
    found.ids.map((guestId) => ({
      weddingId,
      type,
      guestId,
      batchId,
      idempotencyKey: `${type}:${guestId.toHexString()}:${batchId}`,
      note: type === "GUEST_INVITATION" ? note : null,
      replyTo: user.email,
    })),
    now,
  );
  return {
    batchId: jobsCreated > 0 ? batchId : null,
    jobsCreated,
    skippedNoEmail: found.noEmail,
    skippedRecentlyReminded: found.recentlyReminded,
  };
}

/** POST /api/guests/actions/send-invitations (API_DESIGN §47). */
export function sendInvitations(
  user: PublicUser,
  input:
    | { scope: "ALL_UNSENT" | "ALL_PENDING_RSVP"; note: string | null }
    | { scope: "SELECTED"; guestIds: string[]; note: string | null },
  now = new Date(),
): Promise<BulkSendResult> {
  const audience: GuestAudience =
    input.scope === "SELECTED"
      ? { kind: "SELECTED", guestIds: input.guestIds.map((id) => new Types.ObjectId(id)) }
      : { kind: input.scope };
  return enqueue(user, "GUEST_INVITATION", audience, input.note, now);
}

/** POST /api/guests/actions/send-reminders (API_DESIGN §49). Skips recent reminders. */
export function sendReminders(
  user: PublicUser,
  input: { scope: "ALL_PENDING_RSVP" } | { scope: "SELECTED"; guestIds: string[] },
  now = new Date(),
): Promise<BulkSendResult> {
  const remindedBefore = cooldownStart(now);
  const audience: GuestAudience =
    input.scope === "SELECTED"
      ? {
          kind: "SELECTED",
          guestIds: input.guestIds.map((id) => new Types.ObjectId(id)),
          pendingOnly: true,
          remindedBefore,
        }
      : { kind: "ALL_PENDING_RSVP", remindedBefore };
  return enqueue(user, "RSVP_REMINDER", audience, null, now);
}

/* ---------- Batches ---------- */

async function statusOf(weddingId: Types.ObjectId, batchId: string, now: Date) {
  const batch = await batchCounts(weddingId, batchId);
  if (!batch) return null;
  const { counts } = batch;
  const pending = counts.PENDING + counts.PROCESSING;
  const status: EmailBatchStatus = {
    batchId,
    type: batch.type,
    total: Object.values(counts).reduce((a, b) => a + b, 0),
    sent: counts.SENT,
    failed: counts.FAILED,
    pending,
    cancelled: counts.CANCELLED,
    done: pending === 0,
    dailyLimitReached: pending > 0 && (await dailyLimitReached(now)),
    createdAt: batch.createdAt.toISOString(),
  };
  return status;
}

/** GET /api/email-batches/:batchId (API_DESIGN §106). */
export async function getBatchStatus(user: PublicUser, batchId: string, now = new Date()) {
  const { weddingId } = await currentOf(user);
  const status = await statusOf(weddingId, batchId, now);
  if (!status) throw new AppError("NOT_FOUND", "Batch not found");
  return status;
}

/** GET /api/email-batches/latest: the newest batch from the last 7 days, for the banner. */
export async function getLatestBatch(user: PublicUser, now = new Date()) {
  const { weddingId } = await currentOf(user);
  const batchId = await latestBatchId(weddingId, new Date(now.getTime() - 7 * 86_400_000));
  return batchId ? statusOf(weddingId, batchId, now) : null;
}

/** POST /api/email-batches/:batchId/retry-failed (API_DESIGN §106). */
export async function retryFailed(user: PublicUser, batchId: string, now = new Date()) {
  const { weddingId } = await currentOf(user);
  if (!(await batchCounts(weddingId, batchId))) throw new AppError("NOT_FOUND", "Batch not found");
  const retried = await retryFailedJobs(weddingId, batchId, now);
  return { retried };
}

/** Deleting a guest cancels their queued emails (DATABASE_DESIGN §45). */
export function cancelEmailsForGuest(guestId: Types.ObjectId, weddingId: Types.ObjectId) {
  return cancelGuestJobs(guestId, weddingId, new Date());
}

/* ---------- Worker ---------- */

export type WorkerResult = {
  claimed: number;
  sent: number;
  failed: number;
  retrying: number;
  cancelled: number;
  dailyLimitReached: boolean;
};

/** One claimed job: send it, or cancel it if it no longer applies. */
async function deliver(
  job: EmailJobDocument,
  now: Date,
  result: WorkerResult,
): Promise<"stop" | "next"> {
  // Re-claimed after a crash once too often: give up on it.
  if (job.attempts > MAX_ATTEMPTS) {
    await failJob(job, now, "TOO_MANY_ATTEMPTS");
    await markGuestEmailFailed(job.guestId, job.weddingId, now);
    result.failed += 1;
    return "next";
  }
  const [guest, wedding] = await Promise.all([
    findGuestForEmail(job.guestId, job.weddingId),
    findWeddingById(job.weddingId),
  ]);
  const skip =
    !guest || !wedding
      ? "GUEST_DELETED"
      : !guest.email || !guest.emailNormalized
        ? "NO_EMAIL"
        : job.type === "RSVP_REMINDER" && guest.rsvpStatus !== "PENDING"
          ? "ALREADY_REPLIED"
          : null;
  if (skip) {
    await finishJob(job, "CANCELLED", now, { lastError: skip });
    result.cancelled += 1;
    return "next";
  }

  if (!(await reserveDailyEmail(now))) {
    await unclaimJob(job);
    result.dailyLimitReached = true;
    return "stop";
  }

  let email: RenderedEmail;
  try {
    email = await renderFor(job.type, wedding!, guest!, job.note ?? null);
  } catch (error) {
    // Counts as a failed attempt, so a broken job can't be re-claimed forever.
    await releaseDailyEmail(now);
    logger.error("email_jobs.render_failed", { jobId: job._id.toString(), error });
    if (await failJob(job, now, "RENDER_FAILED")) result.failed += 1;
    else result.retrying += 1;
    return "next";
  }
  let providerMessageId: string;
  try {
    const sent = await getEmailService().send({
      to: guest!.email!,
      ...email,
      ...(job.replyTo ? { replyTo: job.replyTo } : {}),
      idempotencyKey: job.idempotencyKey,
      category: job.type === "GUEST_INVITATION" ? "guest-invitation-bulk" : "rsvp-reminder-bulk",
    });
    providerMessageId = sent.providerMessageId;
  } catch {
    const final = await failJob(job, now, "SEND_FAILED");
    if (final) {
      await markGuestEmailFailed(job.guestId, job.weddingId, now);
      result.failed += 1;
    } else {
      result.retrying += 1;
    }
    return "next";
  }
  // Delivered: only the send above counts as a failure, never this bookkeeping.
  await finishJob(job, "SENT", now, { providerMessageId });
  await markGuestEmailed(job.guestId, job.weddingId, job.type, now);
  result.sent += 1;
  return "next";
}

/**
 * Sends up to `limit` due emails (DECISIONS #38: 50 per run, every 10
 * minutes). Stops early at today's quota or when time runs out; whatever is
 * left stays pending for the next run.
 */
export async function processEmailJobs(
  options: { limit?: number; timeBudgetMs?: number; now?: () => Date } = {},
): Promise<WorkerResult> {
  const { limit = EMAILS_PER_RUN, timeBudgetMs = 50_000, now = () => new Date() } = options;
  const started = Date.now();
  const lockId = randomUUID();
  const result: WorkerResult = {
    claimed: 0,
    sent: 0,
    failed: 0,
    retrying: 0,
    cancelled: 0,
    dailyLimitReached: false,
  };
  while (result.claimed < limit && Date.now() - started < timeBudgetMs) {
    const at = now();
    const job = await claimNextJob(lockId, at);
    if (!job) break;
    result.claimed += 1;
    if ((await deliver(job, at, result)) === "stop") break;
  }
  logger.info("email_jobs.run", { ...result });
  return result;
}
