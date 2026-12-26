import { utcToZoned } from "@/lib/dates";
import {
  GUEST_EMAIL_MAX,
  GUEST_NAME_MAX,
  GUEST_NAME_REQUIRED,
  GUEST_NOTES_MAX,
  INVALID_EMAIL,
  INVALID_PHONE,
  MAX_GUESTS_LIMIT,
  PARTY_BELOW_ATTENDING,
  type GuestSide,
  type GuestView,
  type RsvpStatus,
  type UpdateGuestInput,
} from "@/modules/guests/schemas";

/** RSVP pill colours: attending sage, pending sand, declined dusty grey. */
export const RSVP_PILL: Record<RsvpStatus, string> = {
  ATTENDING: "bg-done-bg text-done-fg",
  PENDING: "bg-progress-bg text-progress-fg",
  NOT_ATTENDING: "bg-declined-bg text-declined-fg",
};

export const SHORT_SIDE: Record<GuestSide, string> = {
  BRIDE: "Bride's side",
  GROOM: "Groom's side",
  BOTH: "Both families",
};

export function rsvpText(guest: Pick<GuestView, "rsvpStatus" | "attendingCount">): string {
  if (guest.rsvpStatus === "ATTENDING") return `Attending · ${guest.attendingCount ?? 0}`;
  if (guest.rsvpStatus === "NOT_ATTENDING") return "Declined";
  return "Pending";
}

/** "2 of 2" once replied, "3 invited" while pending. */
export function partyText(guest: Pick<GuestView, "rsvpStatus" | "attendingCount" | "maxGuests">) {
  if (guest.rsvpStatus === "PENDING") return `${guest.maxGuests} invited`;
  return `${guest.attendingCount ?? 0} of ${guest.maxGuests}`;
}

/** "13 Feb" in the wedding's time zone. */
export function eventDay(startsAt: string, timeZone: string): string {
  const { date } = utcToZoned(startsAt, timeZone);
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** "14 Feb 2027" from YYYY-MM-DD. */
export function longDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function whatsappMessage(args: {
  guestName: string;
  groomName: string;
  brideName: string;
  weddingDate: string;
  city: string | null;
  url: string;
}): string {
  const where = args.city ? ` in ${args.city}` : "";
  return `Namaste ${firstName(args.guestName)}! ${args.groomName} & ${args.brideName} would love to celebrate their wedding with you${where} (${longDate(args.weddingDate)}). View your personal invitation and RSVP here: ${args.url}`;
}

/**
 * A wa.me link with the message filled in. The number is used only when it
 * has a country code ("+…"); otherwise WhatsApp asks whom to send it to, so
 * we never guess a country.
 */
export function whatsappUrl(phone: string | null, message: string): string {
  const digits = phone?.trim().startsWith("+") ? phone.replace(/\D/g, "") : "";
  const base = digits.length >= 8 ? `https://wa.me/${digits}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(message)}`;
}

/* ---------- the add / edit form ---------- */

export type GuestFormValues = {
  name: string;
  email: string;
  phone: string;
  side: GuestSide | "";
  maxGuests: number;
  invitedEventIds: string[];
  notes: string;
};
export type GuestFormField = keyof GuestFormValues;
export type GuestFormErrors = Partial<Record<GuestFormField, string>>;

export const emptyGuestForm = (): GuestFormValues => ({
  name: "",
  email: "",
  phone: "",
  side: "",
  maxGuests: 1,
  invitedEventIds: [],
  notes: "",
});

export function formFromGuest(guest: GuestView): GuestFormValues {
  return {
    name: guest.name,
    email: guest.email ?? "",
    phone: guest.phone ?? "",
    side: guest.side ?? "",
    maxGuests: guest.maxGuests,
    invitedEventIds: guest.invitedEvents.map((event) => event.id),
    notes: guest.notes ?? "",
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The same rules as the API, checked first in the browser. */
export function validateGuestForm(values: GuestFormValues, attending = 0): GuestFormErrors {
  const errors: GuestFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = GUEST_NAME_REQUIRED;
  else if (name.length > GUEST_NAME_MAX) errors.name = `Use ${GUEST_NAME_MAX} characters or fewer`;
  const email = values.email.trim();
  if (email && (!EMAIL.test(email) || email.length > GUEST_EMAIL_MAX)) errors.email = INVALID_EMAIL;
  if (values.phone.trim() && !/^[\d\s+()\-.]{1,40}$/.test(values.phone.trim())) {
    errors.phone = INVALID_PHONE;
  }
  if (!Number.isInteger(values.maxGuests) || values.maxGuests < 1) {
    errors.maxGuests = "At least 1 person";
  } else if (values.maxGuests > MAX_GUESTS_LIMIT) {
    errors.maxGuests = `At most ${MAX_GUESTS_LIMIT}`;
  } else if (values.maxGuests < attending) {
    errors.maxGuests = PARTY_BELOW_ATTENDING(attending);
  }
  if (values.notes.length > GUEST_NOTES_MAX) {
    errors.notes = `Use ${GUEST_NOTES_MAX} characters or fewer`;
  }
  return errors;
}

export function createGuestPayload(values: GuestFormValues) {
  return {
    name: values.name.trim(),
    ...(values.email.trim() ? { email: values.email.trim() } : {}),
    ...(values.phone.trim() ? { phone: values.phone.trim() } : {}),
    ...(values.side ? { side: values.side } : {}),
    maxGuests: values.maxGuests,
    invitedEventIds: values.invitedEventIds,
    ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
  };
}

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Only what changed; "" clears a text field and null clears the side. */
export function patchGuestPayload(
  initial: GuestFormValues,
  values: GuestFormValues,
): UpdateGuestInput {
  const payload: UpdateGuestInput = {};
  for (const key of ["name", "email", "phone", "notes"] as const) {
    if (values[key].trim() !== initial[key].trim()) payload[key] = values[key].trim();
  }
  if (values.side !== initial.side) payload.side = values.side || null;
  if (values.maxGuests !== initial.maxGuests) payload.maxGuests = values.maxGuests;
  if (!sameIds(values.invitedEventIds, initial.invitedEventIds)) {
    payload.invitedEventIds = values.invitedEventIds;
  }
  return payload;
}

export const isGuestDirty = (initial: GuestFormValues, values: GuestFormValues) =>
  Object.keys(patchGuestPayload(initial, values)).length > 0;

/** API field errors → form fields ("invitedEventIds.0" → invitedEventIds). */
export function guestErrorsFromServer(details: Record<string, string>): GuestFormErrors {
  const errors: GuestFormErrors = {};
  for (const [path, message] of Object.entries(details)) {
    const key = path.split(".")[0] as GuestFormField;
    if (key in emptyGuestForm()) errors[key] ??= message;
  }
  return errors;
}
