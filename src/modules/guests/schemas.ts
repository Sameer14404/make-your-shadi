import { z } from "zod";

import { objectIdSchema } from "@/lib/object-id";

/**
 * Guests and RSVP (PRD 9.7–9.11, DATABASE_DESIGN §41–48, API_DESIGN §39–52,
 * DECISIONS #34–35). One guest is one invitation for a family or group, with
 * one RSVP for every event on it.
 */

export const RSVP_STATUSES = ["PENDING", "ATTENDING", "NOT_ATTENDING"] as const;
export type RsvpStatus = (typeof RSVP_STATUSES)[number];
export const RSVP_LABELS: Record<RsvpStatus, string> = {
  PENDING: "Pending",
  ATTENDING: "Attending",
  NOT_ATTENDING: "Declined",
};

export const GUEST_SIDES = ["BRIDE", "GROOM", "BOTH"] as const;
export type GuestSide = (typeof GUEST_SIDES)[number];
export const SIDE_LABELS: Record<GuestSide, string> = {
  BRIDE: "Bride's side",
  GROOM: "Groom's side",
  BOTH: "Both families",
};

export const GUEST_NAME_MAX = 120;
export const GUEST_EMAIL_MAX = 254;
export const GUEST_PHONE_MAX = 40;
export const GUEST_NOTES_MAX = 2000;
export const GUEST_SEARCH_MAX = 120;
export const MAX_GUESTS_LIMIT = 10000;
export const MAX_INVITED_EVENTS = 100;
export const RSVP_MESSAGE_MAX = 500;
export const GUEST_PAGE_DEFAULT = 20;
export const GUEST_PAGE_MAX = 100;

export const GUEST_NAME_REQUIRED = "Please enter a guest or family name.";
export const INVALID_EMAIL = "Enter a valid email address.";
export const INVALID_PHONE = "Use digits and + ( ) - . only.";
export const EVENTS_NOT_AVAILABLE = "Choose from this wedding's current events";
export const PARTY_BELOW_ATTENDING = (count: number) =>
  `They've said ${count} ${count === 1 ? "is" : "are"} coming, so the party can't be smaller than ${count}.`;

const tooLong = (max: number) => `Use ${max} characters or fewer`;

const name = z
  .string({ error: GUEST_NAME_REQUIRED })
  .trim()
  .min(1, GUEST_NAME_REQUIRED)
  .max(GUEST_NAME_MAX, tooLong(GUEST_NAME_MAX));

/** Empty string clears; absent leaves as is. */
const optionalEmail = z
  .string()
  .trim()
  .max(GUEST_EMAIL_MAX, tooLong(GUEST_EMAIL_MAX))
  .refine((value) => value === "" || z.email().safeParse(value).success, INVALID_EMAIL);
const optionalPhone = z
  .string()
  .trim()
  .max(GUEST_PHONE_MAX, tooLong(GUEST_PHONE_MAX))
  .regex(/^[\d\s+()\-.]*$/, INVALID_PHONE);
const optionalNotes = z.string().trim().max(GUEST_NOTES_MAX, tooLong(GUEST_NOTES_MAX));
const maxGuests = z
  .number({ error: "Enter how many people can come" })
  .int("Use a whole number")
  .min(1, "At least 1 person")
  .max(MAX_GUESTS_LIMIT, `At most ${MAX_GUESTS_LIMIT}`);
const invitedEventIds = z
  .array(objectIdSchema)
  .max(MAX_INVITED_EVENTS)
  .transform((ids) => [...new Set(ids)]);
const side = z.enum(GUEST_SIDES, { error: "Choose a side" });

export const createGuestSchema = z.strictObject({
  name,
  email: optionalEmail.optional(),
  phone: optionalPhone.optional(),
  side: side.nullable().optional(),
  maxGuests: maxGuests.default(1),
  invitedEventIds: invitedEventIds.default([]),
  notes: optionalNotes.optional(),
});
export type CreateGuestInput = z.input<typeof createGuestSchema>;
export type CreateGuestData = z.output<typeof createGuestSchema>;

export const updateGuestSchema = z
  .strictObject({
    /** The version the form loaded; a newer saved version is a clash (409). */
    version: z.number().int().min(0).optional(),
    name: name.optional(),
    email: optionalEmail.optional(),
    phone: optionalPhone.optional(),
    side: side.nullable().optional(),
    maxGuests: maxGuests.optional(),
    invitedEventIds: invitedEventIds.optional(),
    notes: optionalNotes.optional(),
  })
  .refine(
    (input) =>
      Object.entries(input).some(([key, value]) => key !== "version" && value !== undefined),
    { message: "Change at least one detail" },
  );
export type UpdateGuestInput = z.input<typeof updateGuestSchema>;
export type UpdateGuestData = z.output<typeof updateGuestSchema>;

const booleanText = z.enum(["true", "false"]).transform((value) => value === "true");

export const listGuestsQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(GUEST_PAGE_MAX).default(GUEST_PAGE_DEFAULT),
  search: z.string().trim().max(GUEST_SEARCH_MAX).optional(),
  rsvpStatus: z.enum(RSVP_STATUSES).optional(),
  eventId: objectIdSchema.optional(),
  side: z.enum(GUEST_SIDES).optional(),
  invitationSent: booleanText.optional(),
  /** Only guests whose last email failed (the "View guests" link, step 7). */
  emailFailed: booleanText.optional(),
});
export type ListGuestsQuery = z.output<typeof listGuestsQuerySchema>;

/** POST /api/public/invitations/:token/rsvp (API_DESIGN §51, DECISIONS #35). */
export const rsvpSchema = z
  .strictObject({
    status: z.enum(["ATTENDING", "NOT_ATTENDING"], { error: "Choose accept or decline" }),
    attendingCount: z.number().int().min(0).max(MAX_GUESTS_LIMIT),
    message: z
      .string()
      .trim()
      .max(RSVP_MESSAGE_MAX, tooLong(RSVP_MESSAGE_MAX))
      .optional()
      .transform((value) => (value ? value : null)),
  })
  .refine((input) => (input.status === "ATTENDING" ? input.attendingCount >= 1 : true), {
    message: "Choose how many are coming",
    path: ["attendingCount"],
  })
  .refine((input) => (input.status === "NOT_ATTENDING" ? input.attendingCount === 0 : true), {
    message: "Nobody is coming when you decline",
    path: ["attendingCount"],
  });
export type RsvpInput = z.input<typeof rsvpSchema>;

export const invitationTokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, "Invalid invitation link");

export type GuestEventSummary = {
  id: string;
  name: string;
  startsAt: string;
  archivedAt: string | null;
};

/** A guest as the team sees it. Never includes the invitation token. */
export type GuestView = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  side: GuestSide | null;
  maxGuests: number;
  invitedEvents: GuestEventSummary[];
  notes: string | null;
  rsvpStatus: RsvpStatus;
  attendingCount: number | null;
  rsvpMessage: string | null;
  rsvpUpdatedAt: string | null;
  invitationSentAt: string | null;
  lastReminderSentAt: string | null;
  reminderCount: number;
  /** The last emailed invitation or reminder couldn't be delivered. */
  emailFailedAt: string | null;
  createdAt: string;
  version: number;
};

export type RsvpSummary = {
  totalGuests: number;
  pendingInvitations: number;
  attendingInvitations: number;
  notAttendingInvitations: number;
  totalPeopleAttending: number;
  /** Sum of maximum party sizes. */
  totalPeopleInvited: number;
};

export type GuestEventOption = { id: string; name: string; startsAt: string };

/** What a guest's invitation page shows (API_DESIGN §50). No ids or contacts. */
export type PublicInvitation = {
  guest: {
    name: string;
    maxGuests: number;
    rsvpStatus: RsvpStatus;
    attendingCount: number | null;
    rsvpMessage: string | null;
  };
  wedding: {
    brideName: string;
    groomName: string;
    weddingDate: string;
    timeZone: string;
    title: string | null;
    welcomeMessage: string | null;
    location: string | null;
    rsvpBy: string | null;
  };
  events: Array<{
    name: string;
    type: string | null;
    startsAt: string;
    endsAt: string | null;
    venueName: string | null;
    address: string | null;
    dressCode: string | null;
    description: string | null;
  }>;
  version: number;
};
