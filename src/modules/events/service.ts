import "server-only";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { AppError } from "@/server/http/app-error";

import type { EventDocument } from "./model";
import {
  archiveWeddingEvent,
  findWeddingEvent,
  insertEvent,
  listWeddingEvents,
  updateEventIfUnchanged,
} from "./repository";
import {
  ARCHIVED_READ_ONLY,
  END_AFTER_START,
  type CreateEventData,
  type EventView,
  type UpdateEventData,
} from "./schemas";

/**
 * Events of the signed-in user's wedding (PRD 9.5). Admins and Managers can
 * both plan events (API_DESIGN §30). The wedding always comes from the
 * membership; an event of another wedding is a 404.
 */

async function weddingIdOf(user: PublicUser): Promise<Types.ObjectId> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return new Types.ObjectId(current.wedding._id);
}

const eventConflict = () =>
  new AppError("CONFLICT", "Someone else changed this event. Reload it and try again.");

const OPTIONAL_TEXT = ["venueName", "address", "description", "dressCode", "theme"] as const;

export function toEventView(event: EventDocument): EventView {
  return {
    id: event._id.toString(),
    name: event.name,
    type: event.type ?? null,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt ? event.endsAt.toISOString() : null,
    venueName: event.venueName ?? null,
    address: event.address ?? null,
    description: event.description ?? null,
    dressCode: event.dressCode ?? null,
    theme: event.theme ?? null,
    archivedAt: event.archivedAt ? event.archivedAt.toISOString() : null,
    version: event.__v,
  };
}

export async function listEvents(
  user: PublicUser,
  query: { includeArchived?: boolean; from?: string; to?: string } = {},
): Promise<EventView[]> {
  const weddingId = await weddingIdOf(user);
  const events = await listWeddingEvents(weddingId, {
    includeArchived: query.includeArchived,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
  });
  return events.map(toEventView);
}

async function requireEvent(weddingId: Types.ObjectId, eventId: Types.ObjectId) {
  const event = await findWeddingEvent(eventId, weddingId);
  if (!event) throw new AppError("NOT_FOUND", "Event not found");
  return event;
}

export async function getEvent(user: PublicUser, eventId: Types.ObjectId): Promise<EventView> {
  const weddingId = await weddingIdOf(user);
  return toEventView(await requireEvent(weddingId, eventId));
}

export async function createEvent(user: PublicUser, input: CreateEventData): Promise<EventView> {
  const weddingId = await weddingIdOf(user);
  const created = await insertEvent(weddingId, {
    name: input.name,
    ...(input.type ? { type: input.type } : {}),
    startsAt: new Date(input.startsAt),
    ...(input.endsAt ? { endsAt: new Date(input.endsAt) } : {}),
    ...Object.fromEntries(
      OPTIONAL_TEXT.filter((key) => input[key] !== undefined).map((key) => [key, input[key]]),
    ),
  });
  return toEventView(created);
}

export async function updateEvent(
  user: PublicUser,
  eventId: Types.ObjectId,
  input: UpdateEventData,
): Promise<EventView> {
  const weddingId = await weddingIdOf(user);
  const current = await requireEvent(weddingId, eventId);
  if (current.archivedAt) throw new AppError("EVENT_ARCHIVED", ARCHIVED_READ_ONLY, { status: 409 });
  // The form sends the version it loaded: someone else's save since then is a clash.
  if (input.version !== undefined && input.version !== current.__v) throw eventConflict();

  // Check the merged start/end pair, not just the fields sent.
  const startsAt = input.startsAt ? new Date(input.startsAt) : current.startsAt;
  const endsAt =
    input.endsAt === undefined ? current.endsAt : input.endsAt ? new Date(input.endsAt) : undefined;
  if (endsAt && endsAt <= startsAt) {
    throw new AppError("VALIDATION_ERROR", END_AFTER_START, {
      details: { endsAt: END_AFTER_START },
    });
  }

  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  if (input.name !== undefined) set.name = input.name;
  if (input.type !== undefined) {
    if (input.type) set.type = input.type;
    else unset.push("type");
  }
  if (input.startsAt !== undefined) set.startsAt = startsAt;
  if (input.endsAt !== undefined) {
    if (endsAt) set.endsAt = endsAt;
    else unset.push("endsAt");
  }
  for (const key of OPTIONAL_TEXT) {
    const value = input[key];
    if (value === undefined) continue;
    if (value) set[key] = value;
    else unset.push(key);
  }

  const updated = await updateEventIfUnchanged(eventId, weddingId, current.__v, set, unset);
  if (updated) return toEventView(updated);

  // Changed meanwhile: archived, deleted or edited by someone else.
  const now = await findWeddingEvent(eventId, weddingId);
  if (!now) throw new AppError("NOT_FOUND", "Event not found");
  if (now.archivedAt) throw new AppError("EVENT_ARCHIVED", ARCHIVED_READ_ONLY, { status: 409 });
  throw eventConflict();
}

export async function archiveEvent(
  user: PublicUser,
  eventId: Types.ObjectId,
  now = new Date(),
): Promise<EventView> {
  const weddingId = await weddingIdOf(user);
  await requireEvent(weddingId, eventId);
  const archived = await archiveWeddingEvent(eventId, weddingId, now);
  if (!archived) throw new AppError("NOT_FOUND", "Event not found");
  return toEventView(archived);
}
