import "server-only";

import { findWeddingEventsByIds } from "@/modules/events/repository";
import { findWeddingById } from "@/modules/weddings/repository";
import { AppError } from "@/server/http/app-error";
import { consumeRateLimit, type RateLimitRule } from "@/server/rate-limit/rate-limiter";

import { findGuestByToken, saveRsvpIfUnchanged } from "./repository";
import {
  invitationTokenSchema,
  type PublicInvitation,
  type RsvpStatus,
  rsvpSchema,
} from "./schemas";
import type { z } from "zod";

/**
 * The guest's own invitation (PRD 9.9–9.11, API_DESIGN §50–51). No login: the
 * stable token is the key. Only what the page shows leaves the server — no
 * ids, contacts, notes or other guests.
 */

export const INVITATION_UNAVAILABLE = "This invitation isn't available";

export const RSVP_RATE_LIMITS = {
  perInvitation: { scope: "rsvp:invitation", limit: 20, windowSeconds: 15 * 60 },
  /** Per wedding, so one wedding can never use up another's replies. */
  perWedding: { scope: "rsvp:wedding", limit: 300, windowSeconds: 60 },
  perIp: { scope: "rsvp:ip", limit: 60, windowSeconds: 60 },
} satisfies Record<string, RateLimitRule>;

const unavailable = () => new AppError("NOT_FOUND", INVITATION_UNAVAILABLE);

async function resolve(token: string) {
  if (!invitationTokenSchema.safeParse(token).success) throw unavailable();
  const guest = await findGuestByToken(token);
  if (!guest) throw unavailable();
  const wedding = await findWeddingById(guest.weddingId);
  if (!wedding) throw unavailable();
  return { guest, wedding };
}

export async function getPublicInvitation(token: string): Promise<PublicInvitation> {
  const { guest, wedding } = await resolve(token);
  const events = (await findWeddingEventsByIds(wedding._id, guest.invitedEventIds))
    .filter((event) => !event.archivedAt)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const location = wedding.location ?? {};
  return {
    guest: {
      name: guest.name,
      maxGuests: guest.maxGuests,
      rsvpStatus: guest.rsvpStatus,
      attendingCount: guest.attendingCount ?? null,
      rsvpMessage: guest.rsvpMessage ?? null,
    },
    wedding: {
      brideName: wedding.brideName,
      groomName: wedding.groomName,
      weddingDate: wedding.weddingDate,
      timeZone: wedding.timeZone,
      title: wedding.title ?? null,
      // The couple's note from Wedding details, else the website welcome.
      welcomeMessage: wedding.description ?? wedding.website?.welcomeMessage ?? null,
      location: location.city ?? location.formattedAddress ?? null,
      rsvpBy: wedding.rsvpBy ?? null,
    },
    events: events.map((event) => ({
      name: event.name,
      type: event.type ?? null,
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt ? event.endsAt.toISOString() : null,
      venueName: event.venueName ?? null,
      address: event.address ?? null,
      dressCode: event.dressCode ?? null,
      description: event.description ?? null,
    })),
    version: guest.__v,
  };
}

export const PARTY_SIZE_CHANGED = (max: number) =>
  `Your invitation is now for up to ${max} ${max === 1 ? "person" : "people"}. Please choose again.`;

export type RsvpResult = {
  status: RsvpStatus;
  attendingCount: number;
  message: string | null;
  updatedAt: string | null;
};

/**
 * POST /api/public/invitations/:token/rsvp. The invitation and capacity are
 * checked before any quota is used, so dead links can't drain a limit; the
 * per-invitation limit comes first, then per IP and per wedding.
 */
export async function submitRsvp(
  token: string,
  input: z.output<typeof rsvpSchema>,
  ip: string,
  now = new Date(),
): Promise<RsvpResult> {
  const { guest, wedding } = await resolve(token);
  const partyTooBig = () =>
    new AppError("VALIDATION_ERROR", PARTY_SIZE_CHANGED(guest.maxGuests), {
      details: { attendingCount: PARTY_SIZE_CHANGED(guest.maxGuests) },
    });
  if (input.attendingCount > guest.maxGuests) throw partyTooBig();

  const own = await consumeRateLimit(RSVP_RATE_LIMITS.perInvitation, token, now);
  if (!own.allowed) throw tooMany(own.retryAfterSeconds);
  for (const [rule, subject] of [
    [RSVP_RATE_LIMITS.perIp, ip],
    [RSVP_RATE_LIMITS.perWedding, wedding._id.toString()],
  ] as const) {
    const result = await consumeRateLimit(rule, subject, now);
    if (!result.allowed) throw tooMany(result.retryAfterSeconds);
  }

  const same =
    guest.rsvpStatus === input.status &&
    guest.attendingCount === input.attendingCount &&
    (guest.rsvpMessage ?? null) === input.message;
  if (same) {
    return {
      status: input.status,
      attendingCount: input.attendingCount,
      message: input.message,
      updatedAt: guest.rsvpUpdatedAt ? guest.rsvpUpdatedAt.toISOString() : null,
    };
  }

  const saved = await saveRsvpIfUnchanged(
    guest._id,
    wedding._id,
    token,
    guest.__v,
    { rsvpStatus: input.status, attendingCount: input.attendingCount, rsvpMessage: input.message },
    now,
  );
  if (!saved) {
    const latest = await findGuestByToken(token);
    if (!latest) throw unavailable();
    if (input.attendingCount > latest.maxGuests) {
      throw new AppError("VALIDATION_ERROR", PARTY_SIZE_CHANGED(latest.maxGuests), {
        details: { attendingCount: PARTY_SIZE_CHANGED(latest.maxGuests) },
      });
    }
    throw new AppError(
      "CONFLICT",
      "Your invitation was just updated. Please check your reply and send it again.",
    );
  }
  return {
    status: saved.rsvpStatus,
    attendingCount: saved.attendingCount ?? 0,
    message: saved.rsvpMessage ?? null,
    updatedAt: saved.rsvpUpdatedAt ? saved.rsvpUpdatedAt.toISOString() : null,
  };
}

function tooMany(retryAfterSeconds: number) {
  return new AppError(
    "RATE_LIMITED",
    "Please wait a few minutes before changing your reply again.",
    {
      details: { retryAfterSeconds: String(retryAfterSeconds) },
    },
  );
}

/** Views of invitation pages per IP (DECISIONS #35). */
export const INVITATION_VIEW_PER_IP = {
  scope: "invitation-view:ip",
  limit: 120,
  windowSeconds: 60,
} satisfies RateLimitRule;
