import "server-only";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import { findWeddingEventsByIds, listWeddingEvents } from "@/modules/events/repository";
import { isDuplicateKeyError } from "@/modules/users/repository";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import type { WeddingDocument } from "@/modules/weddings/model";
import { AppError } from "@/server/http/app-error";
import { pagePagination, type PagePagination } from "@/server/http/responses";
import { getVendorDiscoveryService } from "@/server/places";
import { consumeRateLimit, type RateLimitRule } from "@/server/rate-limit/rate-limiter";

import type { VendorDocument } from "./model";
import {
  countWeddingVendors,
  findWeddingVendor,
  insertVendor,
  listWeddingVendors,
  placesInWedding,
  spentPerVendor,
  updateVendorIfUnchanged,
  vendorTotals,
} from "./repository";
import {
  DISCOVERY_QUERIES,
  EVENT_NOT_AVAILABLE,
  VENDOR_ALREADY_ADDED,
  VENDOR_CATEGORY_LABELS,
  type CreateVendorData,
  type DiscoveryPage,
  type DiscoverySearchQuery,
  type ListVendorsQuery,
  type UpdateVendorData,
  type VendorEventOption,
  type VendorFromPlaceData,
  type VendorView,
} from "./schemas";

/**
 * Vendors of the signed-in user's wedding (PRD 9.16–9.17, DECISIONS #40).
 * Admins and Managers have the same rights. The wedding always comes from the
 * membership; another wedding's vendor is a 404.
 */

type Scope = {
  weddingId: Types.ObjectId;
  membershipId: Types.ObjectId;
  wedding: WeddingDocument;
};

async function scopeOf(user: PublicUser): Promise<Scope> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return {
    weddingId: new Types.ObjectId(current.wedding._id),
    membershipId: new Types.ObjectId(current.membershipId),
    wedding: current.wedding as unknown as WeddingDocument,
  };
}

const vendorNotFound = () => new AppError("NOT_FOUND", "Vendor not found");
const vendorConflict = () =>
  new AppError("CONFLICT", "Someone else changed this vendor. Reload it and try again.");
const alreadyAdded = () =>
  new AppError("VENDOR_ALREADY_ADDED", VENDOR_ALREADY_ADDED, { status: 409 });
const invalid = (field: string, message: string) =>
  new AppError("VALIDATION_ERROR", message, { details: { [field]: message } });

/** Searches per wedding and per member (DECISIONS #40). */
export const DISCOVERY_RATE_LIMITS = {
  perWedding: { scope: "discovery:wedding", limit: 100, windowSeconds: 60 * 60 },
  perMember: { scope: "discovery:member", limit: 20, windowSeconds: 60 },
} satisfies Record<string, RateLimitRule>;

/**
 * Every Google call (searches, "load more" and adds) across all weddings, per
 * UTC day, to stay inside Google's free monthly usage (DECISIONS #41).
 */
export const DISCOVERY_DAILY_LIMIT: RateLimitRule = {
  scope: "discovery:all",
  limit: 30,
  windowSeconds: 24 * 60 * 60,
};
export const DAILY_LIMIT_MESSAGE =
  "Vendor search has reached today's limit. Please try again tomorrow, or add vendors yourself.";

/** Counts one Google call against the shared daily cap; 429 once it's used up. */
async function spendDailyGoogleCall() {
  const result = await consumeRateLimit(DISCOVERY_DAILY_LIMIT, "all");
  if (!result.allowed) {
    throw new AppError("DISCOVERY_DAILY_LIMIT", DAILY_LIMIT_MESSAGE, {
      status: 429,
      details: { retryAfterSeconds: String(result.retryAfterSeconds) },
    });
  }
}

/** Adding from Google fetches the place, so it shares the search allowance. */
const FROM_PLACE_LIMIT: RateLimitRule = {
  scope: "discovery:add",
  limit: 60,
  windowSeconds: 60 * 60,
};

async function viewsOf(weddingId: Types.ObjectId, vendors: VendorDocument[]) {
  const eventIds = [...new Set(vendors.flatMap((v) => v.eventIds.map((id) => id.toString())))].map(
    (id) => new Types.ObjectId(id),
  );
  const [events, spent] = await Promise.all([
    findWeddingEventsByIds(weddingId, eventIds),
    spentPerVendor(
      weddingId,
      vendors.map((v) => v._id),
    ),
  ]);
  const eventNames = new Map(events.map((e) => [e._id.toString(), e.name]));
  return vendors.map((vendor): VendorView => ({
    id: vendor._id.toString(),
    name: vendor.name,
    category: vendor.category,
    contactPerson: vendor.contactPerson ?? null,
    phone: vendor.phone ?? null,
    email: vendor.email ?? null,
    address: vendor.address ?? null,
    website: vendor.website ?? null,
    totalAgreedCostPaise: vendor.totalAgreedCostPaise ?? null,
    spentPaise: spent.get(vendor._id.toString()) ?? 0,
    events: vendor.eventIds.flatMap((id) => {
      const name = eventNames.get(id.toString());
      return name ? [{ id: id.toString(), name }] : [];
    }),
    notes: vendor.notes ?? null,
    source: vendor.source,
    googlePlaceId: vendor.googlePlaceId ?? null,
    archivedAt: vendor.archivedAt ? vendor.archivedAt.toISOString() : null,
    createdAt: vendor.createdAt.toISOString(),
    version: vendor.__v,
  }));
}

async function viewOf(weddingId: Types.ObjectId, vendor: VendorDocument) {
  const [view] = await viewsOf(weddingId, [vendor]);
  return view!;
}

/** New or changed event links must be current events of the wedding. */
async function checkEvents(weddingId: Types.ObjectId, ids: string[]) {
  if (!ids.length) return;
  const found = await findWeddingEventsByIds(
    weddingId,
    ids.map((id) => new Types.ObjectId(id)),
  );
  if (found.length !== ids.length || found.some((e) => e.archivedAt)) {
    throw invalid("eventIds", EVENT_NOT_AVAILABLE);
  }
}

/** A website as stored: with its scheme. */
const normaliseWebsite = (value: string) =>
  /^https?:\/\//i.test(value) ? value : `https://${value}`;

/** The optional fields of a create, without empty ones. */
function optionalFields(input: Omit<CreateVendorData, "name" | "category">) {
  const fields: Partial<VendorDocument> = {};
  for (const key of ["contactPerson", "phone", "email", "address", "notes"] as const) {
    const value = input[key];
    if (value) fields[key] = value;
  }
  if (input.website) fields.website = normaliseWebsite(input.website);
  if (input.totalAgreedCostPaise != null) fields.totalAgreedCostPaise = input.totalAgreedCostPaise;
  return fields;
}

/** GET /api/vendors (API_DESIGN §59). */
export async function listVendors(
  user: PublicUser,
  query: ListVendorsQuery,
): Promise<{ data: VendorView[]; pagination: PagePagination }> {
  const { weddingId } = await scopeOf(user);
  const filter = {
    category: query.category,
    search: query.search || undefined,
    includeArchived: query.includeArchived,
  };
  const [vendors, total] = await Promise.all([
    listWeddingVendors(weddingId, filter, {
      skip: (query.page - 1) * query.limit,
      limit: query.limit,
    }),
    countWeddingVendors(weddingId, filter),
  ]);
  return {
    data: await viewsOf(weddingId, vendors),
    pagination: pagePagination(query.page, query.limit, total),
  };
}

/** What the Vendors page starts with. */
export async function getVendorBoard(user: PublicUser): Promise<{
  vendors: VendorView[];
  totals: { count: number; agreedPaise: number; spentPaise: number };
  events: VendorEventOption[];
  discovery: { near: string | null; categories: { value: string; label: string }[] };
}> {
  const { weddingId, wedding } = await scopeOf(user);
  const [vendors, totals, events] = await Promise.all([
    listWeddingVendors(weddingId, { includeArchived: true }, { skip: 0, limit: 500 }),
    vendorTotals(weddingId),
    listWeddingEvents(weddingId),
  ]);
  return {
    vendors: await viewsOf(weddingId, vendors),
    totals,
    events: events.map((e) => ({
      id: e._id.toString(),
      name: e.name,
      startsAt: e.startsAt.toISOString(),
    })),
    discovery: {
      near: placeName(wedding),
      categories: Object.entries(DISCOVERY_QUERIES).map(([value, entry]) => ({
        value,
        label: entry!.label,
      })),
    },
  };
}

/** POST /api/vendors (API_DESIGN §60): source MANUAL. */
export async function createVendor(user: PublicUser, input: CreateVendorData) {
  const { weddingId, membershipId } = await scopeOf(user);
  const eventIds = input.eventIds ?? [];
  await checkEvents(weddingId, eventIds);
  const created = await insertVendor({
    weddingId,
    name: input.name,
    category: input.category,
    ...optionalFields(input),
    eventIds: eventIds.map((id) => new Types.ObjectId(id)),
    source: "MANUAL",
    createdByMembershipId: membershipId,
  });
  return viewOf(weddingId, created);
}

/**
 * POST /api/vendors/from-place (API_DESIGN §61): the place is fetched from
 * Google by the server; the member's own entries win over Google's.
 */
export async function createVendorFromPlace(user: PublicUser, input: VendorFromPlaceData) {
  const { weddingId, membershipId } = await scopeOf(user);
  const eventIds = input.eventIds ?? [];
  await checkEvents(weddingId, eventIds);
  if ((await placesInWedding(weddingId, [input.googlePlaceId])).size) throw alreadyAdded();

  const allowed = await consumeRateLimit(FROM_PLACE_LIMIT, weddingId.toString());
  if (!allowed.allowed) throw tooMany(allowed.retryAfterSeconds);
  await spendDailyGoogleCall();
  const place = await getVendorDiscoveryService().getPlaceDetails(input.googlePlaceId);
  if (!place) throw invalid("googlePlaceId", "That place couldn't be found. Search again.");

  const fromGoogle: Omit<CreateVendorData, "name" | "category"> = {
    phone: place.phone?.replace(/[^\d+ ()-]/g, "").slice(0, 30) ?? undefined,
    address: place.address?.slice(0, 300) ?? undefined,
    website: place.website?.slice(0, 300) ?? undefined,
  };
  const pick = <K extends keyof typeof fromGoogle>(key: K) =>
    input[key] !== undefined ? input[key] : fromGoogle[key];
  try {
    const created = await insertVendor({
      weddingId,
      name: input.name ?? place.name.slice(0, 120),
      category: input.category,
      ...optionalFields({
        contactPerson: input.contactPerson,
        email: input.email,
        notes: input.notes,
        totalAgreedCostPaise: input.totalAgreedCostPaise,
        phone: pick("phone"),
        address: pick("address"),
        website: pick("website"),
      }),
      eventIds: eventIds.map((id) => new Types.ObjectId(id)),
      source: "GOOGLE_PLACES",
      googlePlaceId: place.googlePlaceId,
      createdByMembershipId: membershipId,
    });
    return viewOf(weddingId, created);
  } catch (error) {
    // Two members adding the same place at once.
    if (isDuplicateKeyError(error)) throw alreadyAdded();
    throw error;
  }
}

/** GET /api/vendors/:id (API_DESIGN §62). */
export async function getVendor(user: PublicUser, vendorId: Types.ObjectId) {
  const { weddingId } = await scopeOf(user);
  const vendor = await findWeddingVendor(vendorId, weddingId);
  if (!vendor) throw vendorNotFound();
  return viewOf(weddingId, vendor);
}

/** PATCH /api/vendors/:id (API_DESIGN §63). `archived: false` restores. */
export async function updateVendor(
  user: PublicUser,
  vendorId: Types.ObjectId,
  input: UpdateVendorData,
) {
  const { weddingId } = await scopeOf(user);
  const current = await findWeddingVendor(vendorId, weddingId);
  if (!current) throw vendorNotFound();
  if (input.version !== undefined && input.version !== current.__v) throw vendorConflict();

  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  if (input.name !== undefined) set.name = input.name;
  if (input.category !== undefined) set.category = input.category;
  for (const key of ["contactPerson", "phone", "email", "address", "notes"] as const) {
    const value = input[key];
    if (value === undefined) continue;
    if (value) set[key] = value;
    else unset.push(key);
  }
  if (input.website !== undefined) {
    if (input.website) set.website = normaliseWebsite(input.website);
    else unset.push("website");
  }
  if (input.totalAgreedCostPaise !== undefined) {
    if (input.totalAgreedCostPaise === null) unset.push("totalAgreedCostPaise");
    else set.totalAgreedCostPaise = input.totalAgreedCostPaise;
  }
  if (input.eventIds !== undefined) {
    // Links kept from before may point at events archived since; new ones must be current.
    const kept = new Set(current.eventIds.map((id) => id.toString()));
    await checkEvents(
      weddingId,
      input.eventIds.filter((id) => !kept.has(id)),
    );
    set.eventIds = input.eventIds.map((id) => new Types.ObjectId(id));
  }
  if (input.archived === false) unset.push("archivedAt");

  const updated = await updateVendorIfUnchanged(vendorId, weddingId, current.__v, set, unset);
  if (!updated) {
    throw (await findWeddingVendor(vendorId, weddingId)) ? vendorConflict() : vendorNotFound();
  }
  return viewOf(weddingId, updated);
}

/** DELETE /api/vendors/:id (API_DESIGN §64): archives; linked expenses are kept. */
export async function archiveVendor(user: PublicUser, vendorId: Types.ObjectId): Promise<void> {
  const { weddingId } = await scopeOf(user);
  const current = await findWeddingVendor(vendorId, weddingId);
  if (!current) throw vendorNotFound();
  if (current.archivedAt) return;
  const updated = await updateVendorIfUnchanged(
    vendorId,
    weddingId,
    current.__v,
    {
      archivedAt: new Date(),
    },
    [],
  );
  if (!updated) throw vendorConflict();
}

const tooMany = (retryAfterSeconds: number) =>
  new AppError("RATE_LIMITED", "Too many searches. Please wait a little and try again.", {
    details: { retryAfterSeconds: String(retryAfterSeconds) },
  });

/** "Dehradun, Uttarakhand" from the wedding's place. */
function placeName(wedding: WeddingDocument): string | null {
  const { city, state, formattedAddress } = wedding.location ?? {};
  if (city) return state ? `${city}, ${state}` : city;
  return formattedAddress?.trim() || null;
}

/** Straight-line distance in km, one decimal. */
function distanceKm(
  from: { latitude: number; longitude: number },
  to: { latitude: number | null; longitude: number | null },
): number | null {
  if (to.latitude == null || to.longitude == null) return null;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(to.latitude - from.latitude);
  const dLon = rad(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(a)) * 10) / 10;
}

/** GET /api/vendor-discovery/search (API_DESIGN §65–66, DECISIONS #40). */
export async function searchVendors(
  user: PublicUser,
  query: DiscoverySearchQuery,
): Promise<DiscoveryPage> {
  const { weddingId, membershipId, wedding } = await scopeOf(user);
  const typedNear = query.near?.trim();
  const near = typedNear || placeName(wedding);
  if (!near) {
    throw invalid("near", "Add your wedding's city in Wedding details, or type a city or area.");
  }
  for (const [rule, subject] of [
    [DISCOVERY_RATE_LIMITS.perMember, membershipId.toString()],
    [DISCOVERY_RATE_LIMITS.perWedding, weddingId.toString()],
  ] as const) {
    const result = await consumeRateLimit(rule, subject);
    if (!result.allowed) throw tooMany(result.retryAfterSeconds);
  }

  await spendDailyGoogleCall();

  const what =
    query.query ||
    (query.category ? DISCOVERY_QUERIES[query.category]?.query : undefined) ||
    `wedding ${VENDOR_CATEGORY_LABELS[query.category!].toLowerCase()}`;
  const { latitude, longitude } = wedding.location ?? {};
  // Coordinates only describe the wedding's own place, not a typed one.
  const origin =
    !typedNear && typeof latitude === "number" && typeof longitude === "number"
      ? { latitude, longitude }
      : null;

  const result = await getVendorDiscoveryService().search({
    textQuery: `${what} near ${near}`,
    near: origin ? { ...origin, radiusMeters: 30_000 } : undefined,
    pageToken: query.pageToken,
  });
  const added = await placesInWedding(
    weddingId,
    result.places.map((p) => p.googlePlaceId),
  );
  const label = query.query
    ? `“${query.query}”`
    : (DISCOVERY_QUERIES[query.category!]?.query ?? "Vendors");
  return {
    data: result.places.map((place) => ({
      googlePlaceId: place.googlePlaceId,
      name: place.name,
      rating: place.rating,
      ratingCount: place.ratingCount,
      address: place.address,
      phone: place.phone,
      website: place.website,
      mapsUrl: place.mapsUrl,
      distanceKm: origin ? distanceKm(origin, place) : null,
      inMyVendors: added.has(place.googlePlaceId),
    })),
    nextPageToken: result.nextPageToken,
    heading: `${label.charAt(0).toUpperCase()}${label.slice(1)} near ${near}`,
    near,
  };
}
