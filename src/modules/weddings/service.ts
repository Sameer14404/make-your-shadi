import "server-only";

import { Types } from "mongoose";
import { cache } from "react";

import { todayInTimeZone } from "@/lib/dates";
import type { PublicUser } from "@/modules/auth/schemas";
import {
  findMembershipByUserId,
  findMembershipWithWedding,
} from "@/modules/memberships/repository";
import { generateToken } from "@/server/auth/tokens";
import { AppError } from "@/server/http/app-error";
import { isDuplicateKeyError } from "@/modules/users/repository";

import { takeCurrentWedding } from "./current-handoff";
import type { WeddingDocument } from "./model";
import { createWeddingWithAdmin, findSlugsStartingWith, updateWeddingFields } from "./repository";
import {
  type CreateWeddingData,
  type CreatedWedding,
  PAST_DATE_MESSAGE,
  type UpdateWeddingData,
  type WeddingDetails,
} from "./schemas";
import { baseSlug, nextFreeSlug } from "./slug";

/** Wedding creation and lookup (API_DESIGN §17–§18, PRD 9.2). */

export const ALREADY_HAS_WEDDING_MESSAGE = "You already have a wedding.";
const SLUG_ATTEMPTS = 5;

export type CurrentWedding = {
  wedding: WeddingDocument;
  role: "ADMIN" | "MANAGER";
  /** The caller's own membership (e.g. for "My tasks"). */
  membershipId: string;
};

/** The signed-in user's wedding via their membership, or null if they have none. */
export const getCurrentWedding = cache(async function getCurrentWedding(
  user: PublicUser,
): Promise<CurrentWedding | null> {
  // One round trip; cached per request so the frame and the page share it.
  const found =
    takeCurrentWedding(user) ?? (await findMembershipWithWedding(new Types.ObjectId(user.id)));
  return found
    ? {
        wedding: found.wedding,
        role: found.membership.role,
        membershipId: found.membership._id.toString(),
      }
    : null;
});

export async function hasWedding(user: PublicUser): Promise<boolean> {
  return (await getCurrentWedding(user)) !== null;
}

export async function createWedding(
  user: PublicUser,
  input: CreateWeddingData,
  now = new Date(),
): Promise<CreatedWedding> {
  const userId = new Types.ObjectId(user.id);
  // One wedding per user in V1 (DATABASE_DESIGN §25).
  if (await findMembershipByUserId(userId)) throw alreadyHasWedding();

  // Today or later, in the wedding's own time zone (DECISIONS #22).
  if (input.weddingDate < todayInTimeZone(input.timeZone, now)) throw pastDate();

  const location = withCity(input.location);
  const base = baseSlug(input.brideName, input.groomName, input.weddingDate);

  for (let attempt = 1; ; attempt++) {
    const slug = nextFreeSlug(base, await findSlugsStartingWith(base));
    try {
      const wedding = await createWeddingWithAdmin(
        {
          brideName: input.brideName,
          groomName: input.groomName,
          title: input.title,
          description: input.description,
          weddingDate: input.weddingDate,
          timeZone: input.timeZone,
          location,
          website: { slug },
          gallery: { token: generateToken() },
          createdByUserId: userId,
        },
        userId,
        now,
      );
      return toCreatedWedding(wedding);
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      // A concurrent request for the same user created a membership first.
      if (await findMembershipByUserId(userId)) throw alreadyHasWedding();
      // Otherwise another couple took the slug between our check and insert: retry.
      if (attempt >= SLUG_ATTEMPTS) throw error;
    }
  }
}

/**
 * PATCH /api/wedding (API_DESIGN §18, PRD 9.25). Admins and Managers may edit.
 * The wedding comes from the caller's membership, never from the request.
 * The website slug never changes (API_DESIGN §18), so shared links keep working.
 */
export async function updateWedding(
  user: PublicUser,
  input: UpdateWeddingData,
  now = new Date(),
): Promise<WeddingDetails> {
  const current = await getCurrentWedding(user);
  if (!current) throw noWedding();
  const { wedding } = current;

  // A new date must be today or later. An unchanged date is accepted even if it
  // has passed, so details can still be edited after the wedding (DECISIONS #26).
  if (
    input.weddingDate !== undefined &&
    input.weddingDate !== wedding.weddingDate &&
    input.weddingDate < todayInTimeZone(wedding.timeZone, now)
  ) {
    throw pastDate();
  }

  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  if (input.brideName !== undefined) set.brideName = input.brideName;
  if (input.groomName !== undefined) set.groomName = input.groomName;
  if (input.weddingDate !== undefined) set.weddingDate = input.weddingDate;
  // The location is replaced whole, so stale map data never outlives a new address.
  if (input.location !== undefined) set.location = withCity(input.location);
  for (const key of ["title", "description", "rsvpBy"] as const) {
    if (input[key] === null) unset.push(key);
    else if (input[key] !== undefined) set[key] = input[key];
  }

  const updated = await updateWeddingFields(wedding._id, set, unset);
  if (!updated) throw noWedding();
  return toWeddingDetails(updated);
}

/** A typed "Dehradun, Uttarakhand" gives city "Dehradun" (DECISIONS #24). */
function withCity<T extends { formattedAddress: string; city?: string }>(location: T): T {
  return { ...location, city: location.city ?? location.formattedAddress.split(",")[0].trim() };
}

function pastDate() {
  return new AppError("VALIDATION_ERROR", "Invalid request data", {
    details: { weddingDate: PAST_DATE_MESSAGE },
  });
}

export const NO_WEDDING_MESSAGE = "You don't have a wedding yet";

function noWedding() {
  return new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
}

function alreadyHasWedding() {
  return new AppError("ALREADY_HAS_WEDDING", ALREADY_HAS_WEDDING_MESSAGE, { status: 409 });
}

export function toCreatedWedding(wedding: WeddingDocument): CreatedWedding {
  return {
    id: wedding._id.toString(),
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    weddingDate: wedding.weddingDate,
    website: { slug: wedding.website.slug },
  };
}

/** API_DESIGN §18 shape. The gallery token is deliberately left out. */
export function toWeddingDetails(wedding: WeddingDocument): WeddingDetails {
  const { formattedAddress, city, state, country, latitude, longitude, googlePlaceId } =
    wedding.location ?? {};
  const location = Object.fromEntries(
    Object.entries({
      formattedAddress,
      city,
      state,
      country,
      latitude,
      longitude,
      googlePlaceId,
    }).filter(([, value]) => value !== undefined),
  ) as WeddingDetails["location"];
  return {
    id: wedding._id.toString(),
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    title: wedding.title ?? null,
    description: wedding.description ?? null,
    weddingDate: wedding.weddingDate,
    rsvpBy: wedding.rsvpBy ?? null,
    timeZone: wedding.timeZone,
    location,
    website: {
      slug: wedding.website.slug,
      theme: wedding.website.theme,
      isPublished: wedding.website.isPublished,
      welcomeMessage: wedding.website.welcomeMessage ?? null,
    },
    gallery: {
      isEnabled: wedding.gallery.isEnabled,
      guestUploadsEnabled: wedding.gallery.guestUploadsEnabled,
    },
    livestream: {
      youtubeUrl: wedding.livestream.youtubeUrl ?? null,
      isEnabled: wedding.livestream.isEnabled,
    },
  };
}
