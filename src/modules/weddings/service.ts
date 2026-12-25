import "server-only";

import { Types } from "mongoose";

import { todayInTimeZone } from "@/lib/dates";
import type { PublicUser } from "@/modules/auth/schemas";
import { findMembershipByUserId } from "@/modules/memberships/repository";
import { generateToken } from "@/server/auth/tokens";
import { AppError } from "@/server/http/app-error";
import { isDuplicateKeyError } from "@/modules/users/repository";

import type { WeddingDocument } from "./model";
import { createWeddingWithAdmin, findSlugsStartingWith, findWeddingById } from "./repository";
import {
  type CreateWeddingData,
  type CreatedWedding,
  PAST_DATE_MESSAGE,
  type WeddingDetails,
} from "./schemas";
import { baseSlug, nextFreeSlug } from "./slug";

/** Wedding creation and lookup (API_DESIGN §17–§18, PRD 9.2). */

export const ALREADY_HAS_WEDDING_MESSAGE = "You already have a wedding.";
const SLUG_ATTEMPTS = 5;

export type CurrentWedding = { wedding: WeddingDocument; role: "ADMIN" | "MANAGER" };

/** The signed-in user's wedding via their membership, or null if they have none. */
export async function getCurrentWedding(user: PublicUser): Promise<CurrentWedding | null> {
  const membership = await findMembershipByUserId(new Types.ObjectId(user.id));
  if (!membership) return null;
  const wedding = await findWeddingById(membership.weddingId);
  return wedding ? { wedding, role: membership.role } : null;
}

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
  if (input.weddingDate < todayInTimeZone(input.timeZone, now)) {
    throw new AppError("VALIDATION_ERROR", "Invalid request data", {
      details: { weddingDate: PAST_DATE_MESSAGE },
    });
  }

  const location = {
    ...input.location,
    // A typed "Dehradun, Uttarakhand" gives city "Dehradun" (DECISIONS #24).
    city: input.location.city ?? input.location.formattedAddress.split(",")[0].trim(),
  };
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
