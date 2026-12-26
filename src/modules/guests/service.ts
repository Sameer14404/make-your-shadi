import "server-only";

import { randomBytes } from "node:crypto";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import type { EventDocument } from "@/modules/events/model";
import { findWeddingEventsByIds, listWeddingEvents } from "@/modules/events/repository";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { getServerEnv } from "@/config/env";
import { AppError } from "@/server/http/app-error";
import { pagePagination, type PagePagination } from "@/server/http/responses";

import { cancelGuestJobs } from "@/modules/guest-emails/repository";

import type { GuestDocument } from "./model";
import {
  countWeddingGuests,
  deleteWeddingGuest,
  findWeddingGuest,
  findWeddingGuestToken,
  insertGuest,
  listWeddingGuests,
  rsvpCounts,
  updateGuestIfUnchanged,
  type GuestFilter,
} from "./repository";
import {
  EVENTS_NOT_AVAILABLE,
  PARTY_BELOW_ATTENDING,
  type CreateGuestData,
  type GuestEventOption,
  type GuestView,
  type ListGuestsQuery,
  type RsvpSummary,
  type UpdateGuestData,
} from "./schemas";

/**
 * The guest list (PRD 9.7–9.8, API_DESIGN §39–45, §52). Admins and Managers
 * have the same rights. The wedding always comes from the membership; another
 * wedding's guest is a 404 and its events are refused like missing ones.
 */

async function weddingIdOf(user: PublicUser): Promise<Types.ObjectId> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return new Types.ObjectId(current.wedding._id);
}

const guestNotFound = () => new AppError("NOT_FOUND", "Guest not found");
const guestConflict = () =>
  new AppError("CONFLICT", "Someone else changed this guest. Reload it and try again.");
const invalid = (field: string, message: string) =>
  new AppError("VALIDATION_ERROR", message, { details: { [field]: message } });

/** 32 random bytes, base64url: the stable invitation secret (API_DESIGN §44). */
export function newInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Invitation links always use the configured origin, never the Host header. */
export function invitationUrl(token: string): string {
  return new URL(`/invite/${token}`, getServerEnv().NEXT_PUBLIC_APP_URL).toString();
}

async function eventMap(weddingId: Types.ObjectId, guests: GuestDocument[]) {
  const ids = [
    ...new Set(guests.flatMap((guest) => guest.invitedEventIds.map((id) => id.toString()))),
  ].map((id) => new Types.ObjectId(id));
  const events = await findWeddingEventsByIds(weddingId, ids);
  return new Map(events.map((event) => [event._id.toString(), event]));
}

function toGuestView(guest: GuestDocument, events: Map<string, EventDocument>): GuestView {
  const invitedEvents = guest.invitedEventIds
    .flatMap((id) => {
      const event = events.get(id.toString());
      return event ? [event] : [];
    })
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map((event) => ({
      id: event._id.toString(),
      name: event.name,
      startsAt: event.startsAt.toISOString(),
      archivedAt: event.archivedAt ? event.archivedAt.toISOString() : null,
    }));
  return {
    id: guest._id.toString(),
    name: guest.name,
    email: guest.email ?? null,
    phone: guest.phone ?? null,
    side: guest.side ?? null,
    maxGuests: guest.maxGuests,
    invitedEvents,
    notes: guest.notes ?? null,
    rsvpStatus: guest.rsvpStatus,
    attendingCount: guest.attendingCount ?? null,
    rsvpMessage: guest.rsvpMessage ?? null,
    rsvpUpdatedAt: guest.rsvpUpdatedAt ? guest.rsvpUpdatedAt.toISOString() : null,
    invitationSentAt: guest.invitationSentAt ? guest.invitationSentAt.toISOString() : null,
    lastReminderSentAt: guest.lastReminderSentAt ? guest.lastReminderSentAt.toISOString() : null,
    reminderCount: guest.reminderCount ?? 0,
    emailFailedAt: guest.emailFailedAt ? guest.emailFailedAt.toISOString() : null,
    createdAt: guest.createdAt.toISOString(),
    version: guest.__v,
  };
}

async function viewsOf(weddingId: Types.ObjectId, guests: GuestDocument[]) {
  const events = await eventMap(weddingId, guests);
  return guests.map((guest) => toGuestView(guest, events));
}

/** GET /api/guests: searched, filtered and paged by name. */
export async function listGuests(
  user: PublicUser,
  query: ListGuestsQuery,
): Promise<{ data: GuestView[]; pagination: PagePagination }> {
  const weddingId = await weddingIdOf(user);
  const filter: GuestFilter = {
    search: query.search || undefined,
    rsvpStatus: query.rsvpStatus,
    side: query.side,
    eventId: query.eventId ? new Types.ObjectId(query.eventId) : undefined,
    invitationSent: query.invitationSent,
    emailFailed: query.emailFailed,
  };
  const [guests, total] = await Promise.all([
    listWeddingGuests(weddingId, filter, {
      skip: (query.page - 1) * query.limit,
      limit: query.limit,
    }),
    countWeddingGuests(weddingId, filter),
  ]);
  return {
    data: await viewsOf(weddingId, guests),
    pagination: pagePagination(query.page, query.limit, total),
  };
}

/** GET /api/guests/rsvp-summary (API_DESIGN §52). */
export async function getRsvpSummary(
  user: PublicUser,
  eventId?: Types.ObjectId,
): Promise<RsvpSummary> {
  return summaryFor(await weddingIdOf(user), eventId);
}

export async function summaryFor(
  weddingId: Types.ObjectId,
  eventId?: Types.ObjectId,
): Promise<RsvpSummary> {
  const counts = await rsvpCounts(weddingId, eventId);
  return {
    totalGuests: counts.totalGuests,
    pendingInvitations: counts.pending,
    attendingInvitations: counts.attending,
    notAttendingInvitations: counts.notAttending,
    totalPeopleAttending: counts.peopleAttending,
    totalPeopleInvited: counts.peopleInvited,
  };
}

/** Active events, by start: what a guest can be invited to. */
export async function listGuestEventOptions(user: PublicUser): Promise<GuestEventOption[]> {
  const events = await listWeddingEvents(await weddingIdOf(user));
  return events.map((event) => ({
    id: event._id.toString(),
    name: event.name,
    startsAt: event.startsAt.toISOString(),
  }));
}

/** New event links must be active events of the same wedding. */
async function checkEvents(weddingId: Types.ObjectId, ids: string[]) {
  if (ids.length === 0) return;
  const found = await findWeddingEventsByIds(
    weddingId,
    ids.map((id) => new Types.ObjectId(id)),
  );
  const active = new Set(found.filter((e) => !e.archivedAt).map((e) => e._id.toString()));
  if (ids.some((id) => !active.has(id))) throw invalid("invitedEventIds", EVENTS_NOT_AVAILABLE);
}

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function createGuest(user: PublicUser, input: CreateGuestData): Promise<GuestView> {
  const weddingId = await weddingIdOf(user);
  await checkEvents(weddingId, input.invitedEventIds);
  const fields: Record<string, unknown> = {
    weddingId,
    name: input.name,
    maxGuests: input.maxGuests,
    invitedEventIds: input.invitedEventIds.map((id) => new Types.ObjectId(id)),
    invitationToken: newInvitationToken(),
    rsvpStatus: "PENDING",
    attendingCount: null,
  };
  if (input.email) {
    fields.email = input.email;
    fields.emailNormalized = normalizeEmail(input.email);
  }
  if (input.phone) fields.phone = input.phone;
  if (input.side) fields.side = input.side;
  if (input.notes) fields.notes = input.notes;
  const guest = await insertGuest(fields);
  return (await viewsOf(weddingId, [guest]))[0];
}

async function requireGuest(weddingId: Types.ObjectId, guestId: Types.ObjectId) {
  const guest = await findWeddingGuest(guestId, weddingId);
  if (!guest) throw guestNotFound();
  return guest;
}

export async function getGuest(user: PublicUser, guestId: Types.ObjectId): Promise<GuestView> {
  const weddingId = await weddingIdOf(user);
  return (await viewsOf(weddingId, [await requireGuest(weddingId, guestId)]))[0];
}

/**
 * PATCH /api/guests/:id (API_DESIGN §42). RSVP, token and delivery fields are
 * server-owned. The party can't shrink below a saved reply.
 */
export async function updateGuest(
  user: PublicUser,
  guestId: Types.ObjectId,
  input: UpdateGuestData,
): Promise<GuestView> {
  const weddingId = await weddingIdOf(user);
  const current = await requireGuest(weddingId, guestId);
  if (input.version !== undefined && input.version !== current.__v) throw guestConflict();

  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  if (input.name !== undefined) set.name = input.name;
  if (input.email !== undefined) {
    if (input.email) {
      set.email = input.email;
      set.emailNormalized = normalizeEmail(input.email);
    } else unset.push("email", "emailNormalized");
  }
  for (const key of ["phone", "notes"] as const) {
    if (input[key] === undefined) continue;
    if (input[key]) set[key] = input[key];
    else unset.push(key);
  }
  if (input.side !== undefined) {
    if (input.side) set.side = input.side;
    else unset.push("side");
  }

  const guard: Record<string, unknown> = {};
  if (input.maxGuests !== undefined) {
    const attending = current.attendingCount ?? 0;
    if (input.maxGuests < attending) {
      throw invalid("maxGuests", PARTY_BELOW_ATTENDING(attending));
    }
    set.maxGuests = input.maxGuests;
    // A reply saved meanwhile must still fit.
    guard.$or = [{ attendingCount: null }, { attendingCount: { $lte: input.maxGuests } }];
  }
  if (input.invitedEventIds !== undefined) {
    // Links that are already there (even to archived events) may stay; new ones are checked.
    const existing = new Set(current.invitedEventIds.map((id) => id.toString()));
    await checkEvents(
      weddingId,
      input.invitedEventIds.filter((id) => !existing.has(id)),
    );
    set.invitedEventIds = input.invitedEventIds.map((id) => new Types.ObjectId(id));
  }

  const updated = await updateGuestIfUnchanged(guestId, weddingId, current.__v, set, unset, guard);
  if (!updated) {
    if (!(await findWeddingGuest(guestId, weddingId))) throw guestNotFound();
    throw guestConflict();
  }
  return (await viewsOf(weddingId, [updated]))[0];
}

/** Hard delete (API_DESIGN §43): the link stops working at once. */
export async function deleteGuest(user: PublicUser, guestId: Types.ObjectId): Promise<void> {
  const weddingId = await weddingIdOf(user);
  if (!(await deleteWeddingGuest(guestId, weddingId))) throw guestNotFound();
  // Queued emails for this guest are cancelled (DATABASE_DESIGN §45).
  await cancelGuestJobs(guestId, weddingId, new Date());
}

/** GET /api/guests/:id/invitation-link (API_DESIGN §45). */
export async function getInvitationLink(
  user: PublicUser,
  guestId: Types.ObjectId,
): Promise<{ url: string }> {
  const weddingId = await weddingIdOf(user);
  const token = await findWeddingGuestToken(guestId, weddingId);
  if (!token) throw guestNotFound();
  return { url: invitationUrl(token) };
}
