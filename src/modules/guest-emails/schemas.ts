import { z } from "zod";

import { objectIdSchema } from "@/lib/object-id";
import { GUEST_PAGE_MAX } from "@/modules/guests/schemas";

/** Email invitations and RSVP reminders (PRD 9.12–9.13, API_DESIGN §46–49, DECISIONS #38). */

export const EMAIL_JOB_TYPES = ["GUEST_INVITATION", "RSVP_REMINDER"] as const;
export type EmailJobType = (typeof EMAIL_JOB_TYPES)[number];
export const EMAIL_JOB_STATUSES = ["PENDING", "PROCESSING", "SENT", "FAILED", "CANCELLED"] as const;
export type EmailJobStatus = (typeof EMAIL_JOB_STATUSES)[number];

/** Emails per worker run, and runs are 10 minutes apart (DECISIONS #38). */
export const EMAILS_PER_RUN = 50;
/** Bulk guest emails per UTC day; the rest of Resend's ~100 is headroom. */
export const DAILY_EMAIL_LIMIT = 90;
export const MAX_ATTEMPTS = 3;
export const RETRY_DELAY_MINUTES = 10;
export const STUCK_AFTER_MINUTES = 10;
/** Bulk reminders skip guests reminded this recently. */
export const REMINDER_COOLDOWN_HOURS = 24;
export const PERSONAL_NOTE_MAX = 300;

export const DAILY_LIMIT_MESSAGE =
  "Today's email limit has been reached. Please try again tomorrow.";
export const ALREADY_SENDING_MESSAGE =
  "Emails are still being sent. Wait for them to finish, then try again.";

const note = z
  .string()
  .trim()
  .max(PERSONAL_NOTE_MAX, `Use ${PERSONAL_NOTE_MAX} characters or fewer`)
  .optional()
  .transform((value) => (value ? value : null));

const guestIds = z
  .array(objectIdSchema)
  .min(1, "Choose at least one guest")
  .max(GUEST_PAGE_MAX)
  .transform((ids) => [...new Set(ids)]);

/** POST /api/guests/actions/send-invitations (API_DESIGN §47). */
export const sendInvitationsSchema = z.discriminatedUnion("scope", [
  z.strictObject({ scope: z.literal("ALL_UNSENT"), note }),
  z.strictObject({ scope: z.literal("ALL_PENDING_RSVP"), note }),
  z.strictObject({ scope: z.literal("SELECTED"), guestIds, note }),
]);
export type SendInvitationsInput = z.input<typeof sendInvitationsSchema>;

/** POST /api/guests/actions/send-reminders (API_DESIGN §49). */
export const sendRemindersSchema = z.discriminatedUnion("scope", [
  z.strictObject({ scope: z.literal("ALL_PENDING_RSVP") }),
  z.strictObject({ scope: z.literal("SELECTED"), guestIds }),
]);

/** POST /api/guests/:guestId/send-invitation (API_DESIGN §46). */
export const sendOneInvitationSchema = z.strictObject({ note });

export const emailPreviewQuerySchema = z.strictObject({
  type: z.enum(["INVITATION", "REMINDER"]),
});

export const batchIdSchema = z.strictObject({
  batchId: z.string().regex(/^[a-f0-9]{24}$/, "Invalid batch"),
});

/** Counts for the summary strip and the send dialogs. */
export type GuestEmailSummary = {
  totalGuests: number;
  emailed: number;
  /** Has an email and hasn't been emailed yet. */
  notSent: number;
  noEmail: number;
  pending: number;
  pendingWithEmail: number;
  /** Pending, with an email, reminded within the cooldown: bulk skips them. */
  remindedRecently: number;
  dailyLimitReached: boolean;
};

export type EmailBatchStatus = {
  batchId: string;
  type: EmailJobType;
  total: number;
  sent: number;
  failed: number;
  pending: number;
  cancelled: number;
  done: boolean;
  /** Waiting on today's quota; sending continues tomorrow. */
  dailyLimitReached: boolean;
  createdAt: string;
};

export type BulkSendResult = {
  batchId: string | null;
  jobsCreated: number;
  skippedNoEmail: number;
  skippedRecentlyReminded: number;
};
