import "server-only";

import { Types } from "mongoose";

import { GuestModel, type GuestDocument } from "@/modules/guests/model";
import { connectToDatabase } from "@/server/db/mongoose";

import { EmailJobModel, EmailUsageModel, type EmailJobDocument } from "./model";
import {
  DAILY_EMAIL_LIMIT,
  MAX_ATTEMPTS,
  RETRY_DELAY_MINUTES,
  STUCK_AFTER_MINUTES,
  type EmailJobStatus,
  type EmailJobType,
} from "./schemas";

/** Every wedding-owned query is scoped by weddingId (CLAUDE.md). */

const FINISHED_TTL_DAYS = 30;
const finishedExpiry = (now: Date) => new Date(now.getTime() + FINISHED_TTL_DAYS * 86_400_000);

/** UTC day, the quota window. */
export const utcDay = (now: Date) => now.toISOString().slice(0, 10);

/* ---------- Guests ---------- */

export type EmailAudienceCounts = {
  totalGuests: number;
  emailed: number;
  notSent: number;
  noEmail: number;
  pending: number;
  pendingWithEmail: number;
  remindedRecently: number;
};

export async function emailAudienceCounts(
  weddingId: Types.ObjectId,
  remindedSince: Date,
): Promise<EmailAudienceCounts> {
  await connectToDatabase();
  const [row] = await GuestModel.aggregate<EmailAudienceCounts>([
    { $match: { weddingId } },
    {
      $project: {
        withEmail: { $gt: [{ $strLenCP: { $ifNull: ["$emailNormalized", ""] } }, 0] },
        emailed: { $gt: ["$invitationSentAt", null] },
        pending: { $eq: ["$rsvpStatus", "PENDING"] },
        recent: { $gte: [{ $ifNull: ["$lastReminderSentAt", new Date(0)] }, remindedSince] },
      },
    },
    {
      $group: {
        _id: null,
        totalGuests: { $sum: 1 },
        emailed: { $sum: { $cond: ["$emailed", 1, 0] } },
        notSent: { $sum: { $cond: [{ $and: ["$withEmail", { $not: "$emailed" }] }, 1, 0] } },
        noEmail: { $sum: { $cond: ["$withEmail", 0, 1] } },
        pending: { $sum: { $cond: ["$pending", 1, 0] } },
        pendingWithEmail: { $sum: { $cond: [{ $and: ["$pending", "$withEmail"] }, 1, 0] } },
        remindedRecently: {
          $sum: { $cond: [{ $and: ["$pending", "$withEmail", "$recent"] }, 1, 0] },
        },
      },
    },
  ]).exec();
  return (
    row ?? {
      totalGuests: 0,
      emailed: 0,
      notSent: 0,
      noEmail: 0,
      pending: 0,
      pendingWithEmail: 0,
      remindedRecently: 0,
    }
  );
}

export type GuestAudience =
  | { kind: "ALL_UNSENT" }
  | { kind: "ALL_PENDING_RSVP"; remindedBefore?: Date }
  | { kind: "SELECTED"; guestIds: Types.ObjectId[]; pendingOnly?: boolean; remindedBefore?: Date };

/** The guests a bulk send goes to (with an email), and how many were skipped. */
export async function findAudience(
  weddingId: Types.ObjectId,
  audience: GuestAudience,
): Promise<{ ids: Types.ObjectId[]; noEmail: number; recentlyReminded: number; found: number }> {
  await connectToDatabase();
  const base: Record<string, unknown> = { weddingId };
  if (audience.kind === "ALL_UNSENT") base.invitationSentAt = null;
  if (audience.kind === "ALL_PENDING_RSVP") base.rsvpStatus = "PENDING";
  if (audience.kind === "SELECTED") {
    base._id = { $in: audience.guestIds };
    if (audience.pendingOnly) base.rsvpStatus = "PENDING";
  }
  const guests = await GuestModel.find(base)
    .select({ _id: 1, emailNormalized: 1, lastReminderSentAt: 1 })
    .lean<Pick<GuestDocument, "_id" | "emailNormalized" | "lastReminderSentAt">[]>()
    .exec();
  const remindedBefore = "remindedBefore" in audience ? audience.remindedBefore : undefined;
  let noEmail = 0;
  let recentlyReminded = 0;
  const ids: Types.ObjectId[] = [];
  for (const guest of guests) {
    if (!guest.emailNormalized) noEmail += 1;
    else if (
      remindedBefore &&
      guest.lastReminderSentAt &&
      guest.lastReminderSentAt >= remindedBefore
    )
      recentlyReminded += 1;
    else ids.push(guest._id);
  }
  return { ids, noEmail, recentlyReminded, found: guests.length };
}

/** A guest with their invitation token, for building the email. */
export async function findGuestForEmail(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<GuestDocument | null> {
  await connectToDatabase();
  return GuestModel.findOne({ _id: guestId, weddingId })
    .select("+invitationToken")
    .lean<GuestDocument>()
    .exec();
}

export async function markGuestEmailed(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
  type: EmailJobType,
  now: Date,
): Promise<void> {
  await connectToDatabase();
  const update =
    type === "GUEST_INVITATION"
      ? { $set: { invitationSentAt: now }, $unset: { emailFailedAt: 1 } }
      : {
          $set: { lastReminderSentAt: now },
          $inc: { reminderCount: 1 },
          $unset: { emailFailedAt: 1 },
        };
  // Not a version change for the edit form, so __v is left alone.
  await GuestModel.updateOne({ _id: guestId, weddingId }, update).exec();
}

export async function markGuestEmailFailed(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
  now: Date,
): Promise<void> {
  await connectToDatabase();
  await GuestModel.updateOne({ _id: guestId, weddingId }, { $set: { emailFailedAt: now } }).exec();
}

/* ---------- Daily quota ---------- */

/** Takes one email from today's quota; false when it's used up. */
export async function reserveDailyEmail(now: Date, limit = DAILY_EMAIL_LIMIT): Promise<boolean> {
  await connectToDatabase();
  const day = utcDay(now);
  try {
    const row = await EmailUsageModel.findOneAndUpdate(
      { day, count: { $lt: limit } },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(now.getTime() + 3 * 86_400_000) } },
      { upsert: true, new: true },
    ).exec();
    return Boolean(row);
  } catch (error) {
    // The upsert collides with today's full row: the quota is used up.
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

/** Gives back a reserved email that was never handed to the provider. */
export async function releaseDailyEmail(now: Date): Promise<void> {
  await connectToDatabase();
  await EmailUsageModel.updateOne(
    { day: utcDay(now), count: { $gt: 0 } },
    { $inc: { count: -1 } },
  ).exec();
}

export async function dailyLimitReached(now: Date, limit = DAILY_EMAIL_LIMIT): Promise<boolean> {
  await connectToDatabase();
  const row = await EmailUsageModel.findOne({ day: utcDay(now) })
    .lean()
    .exec();
  return (row?.count ?? 0) >= limit;
}

/* ---------- Jobs ---------- */

export async function hasActiveJobs(weddingId: Types.ObjectId): Promise<boolean> {
  await connectToDatabase();
  return Boolean(
    await EmailJobModel.exists({ weddingId, status: { $in: ["PENDING", "PROCESSING"] } }).exec(),
  );
}

export async function insertJobs(
  jobs: Array<
    Pick<EmailJobDocument, "weddingId" | "type" | "guestId" | "batchId" | "idempotencyKey"> & {
      note?: string | null;
      replyTo?: string;
    }
  >,
  now: Date,
): Promise<number> {
  if (jobs.length === 0) return 0;
  await connectToDatabase();
  const docs = jobs.map(({ note, ...job }) => ({
    ...job,
    ...(note ? { note } : {}),
    status: "PENDING",
    attempts: 0,
    nextAttemptAt: now,
  }));
  try {
    const inserted = await EmailJobModel.insertMany(docs, { ordered: false });
    return inserted.length;
  } catch (error) {
    // Duplicate idempotency keys are skipped; the rest are kept.
    const result = error as { code?: number; insertedDocs?: unknown[]; writeErrors?: unknown[] };
    if (result.writeErrors || result.code === 11000) return result.insertedDocs?.length ?? 0;
    throw error;
  }
}

/** Atomically claims the next due job, or a stuck one (DATABASE_DESIGN §72–73). */
export async function claimNextJob(lockId: string, now: Date): Promise<EmailJobDocument | null> {
  await connectToDatabase();
  const stuckBefore = new Date(now.getTime() - STUCK_AFTER_MINUTES * 60_000);
  return EmailJobModel.findOneAndUpdate(
    {
      $or: [
        { status: "PENDING", nextAttemptAt: { $lte: now } },
        { status: "PROCESSING", lockedAt: { $lt: stuckBefore } },
      ],
    },
    { $set: { status: "PROCESSING", lockedAt: now, lockId }, $inc: { attempts: 1 } },
    { sort: { nextAttemptAt: 1, createdAt: 1 }, new: true },
  )
    .lean<EmailJobDocument>()
    .exec();
}

/** Puts a claimed job back untouched (e.g. today's quota ran out). */
export async function unclaimJob(job: EmailJobDocument): Promise<void> {
  await EmailJobModel.updateOne(
    { _id: job._id, lockId: job.lockId },
    { $set: { status: "PENDING" }, $inc: { attempts: -1 }, $unset: { lockedAt: 1, lockId: 1 } },
  ).exec();
}

export async function finishJob(
  job: EmailJobDocument,
  status: Extract<EmailJobStatus, "SENT" | "CANCELLED">,
  now: Date,
  fields: { providerMessageId?: string; lastError?: string } = {},
): Promise<void> {
  await EmailJobModel.updateOne(
    { _id: job._id, lockId: job.lockId },
    {
      $set: {
        status,
        ...fields,
        ...(status === "SENT" ? { sentAt: now } : {}),
        expiresAt: finishedExpiry(now),
      },
      $unset: { lockedAt: 1, lockId: 1 },
    },
  ).exec();
}

/** A failed attempt: retried later, or FAILED after the last attempt. Returns true when final. */
export async function failJob(job: EmailJobDocument, now: Date, code: string): Promise<boolean> {
  const final = job.attempts >= MAX_ATTEMPTS;
  await EmailJobModel.updateOne(
    { _id: job._id, lockId: job.lockId },
    final
      ? {
          $set: { status: "FAILED", lastError: code, expiresAt: finishedExpiry(now) },
          $unset: { lockedAt: 1, lockId: 1 },
        }
      : {
          $set: {
            status: "PENDING",
            lastError: code,
            nextAttemptAt: new Date(now.getTime() + RETRY_DELAY_MINUTES * 60_000),
          },
          $unset: { lockedAt: 1, lockId: 1 },
        },
  ).exec();
  return final;
}

export async function cancelGuestJobs(
  guestId: Types.ObjectId,
  weddingId: Types.ObjectId,
  now: Date,
) {
  await connectToDatabase();
  await EmailJobModel.updateMany(
    { guestId, weddingId, status: "PENDING" },
    { $set: { status: "CANCELLED", lastError: "GUEST_DELETED", expiresAt: finishedExpiry(now) } },
  ).exec();
}

export type BatchCounts = {
  type: EmailJobType;
  createdAt: Date;
  counts: Record<EmailJobStatus, number>;
};

export async function batchCounts(
  weddingId: Types.ObjectId,
  batchId: string,
): Promise<BatchCounts | null> {
  await connectToDatabase();
  const rows = await EmailJobModel.aggregate<{
    _id: EmailJobStatus;
    n: number;
    type: EmailJobType;
    createdAt: Date;
  }>([
    { $match: { weddingId, batchId } },
    {
      $group: {
        _id: "$status",
        n: { $sum: 1 },
        type: { $first: "$type" },
        createdAt: { $min: "$createdAt" },
      },
    },
  ]).exec();
  if (rows.length === 0) return null;
  const counts = { PENDING: 0, PROCESSING: 0, SENT: 0, FAILED: 0, CANCELLED: 0 };
  for (const row of rows) counts[row._id] = row.n;
  const createdAt = rows.reduce(
    (min, row) => (row.createdAt < min ? row.createdAt : min),
    rows[0]!.createdAt,
  );
  return { type: rows[0]!.type, createdAt, counts };
}

/** The wedding's most recent batch since `since`, if any. */
export async function latestBatchId(
  weddingId: Types.ObjectId,
  since: Date,
): Promise<string | null> {
  await connectToDatabase();
  const job = await EmailJobModel.findOne({ weddingId, createdAt: { $gte: since } })
    .sort({ createdAt: -1 })
    .select({ batchId: 1 })
    .lean<Pick<EmailJobDocument, "batchId">>()
    .exec();
  return job?.batchId ?? null;
}

export async function retryFailedJobs(
  weddingId: Types.ObjectId,
  batchId: string,
  now: Date,
): Promise<number> {
  await connectToDatabase();
  const result = await EmailJobModel.updateMany(
    { weddingId, batchId, status: "FAILED" },
    {
      $set: { status: "PENDING", attempts: 0, nextAttemptAt: now },
      $unset: { expiresAt: 1, lastError: 1 },
    },
  ).exec();
  return result.modifiedCount;
}

export const newBatchId = () => new Types.ObjectId().toHexString();
