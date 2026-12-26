import "server-only";

import { getServerEnv } from "@/config/env";
import { AppError } from "@/server/http/app-error";
import { logger } from "@/server/logging/logger";

import type {
  DiscoveredVendor,
  PlaceDetails,
  VendorDiscoveryService,
  VendorSearchInput,
  VendorSearchResult,
} from "./vendor-discovery-service";

/** Places API (New). The key travels in a header, never in a URL. */
const BASE = "https://places.googleapis.com/v1";
const PLACE_FIELDS = [
  "id",
  "displayName",
  "rating",
  "userRatingCount",
  "formattedAddress",
  "location",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteUri",
  "googleMapsUri",
];
const TIMEOUT_MS = 8000;
const PAGE_SIZE = 20;
/** Google's place ids: letters, digits, "-" and "_". */
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;

export const DISCOVERY_UNAVAILABLE = "Vendor discovery is temporarily unavailable.";
const unavailable = () => new AppError("EXTERNAL_SERVICE_ERROR", DISCOVERY_UNAVAILABLE);

type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
};

/** Only http(s) links reach the page. */
function safeUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function mapPlace(place: GooglePlace): DiscoveredVendor | null {
  const name = place.displayName?.text?.trim();
  if (!place.id || !name) return null;
  return {
    googlePlaceId: place.id,
    name,
    rating: typeof place.rating === "number" ? place.rating : null,
    ratingCount: typeof place.userRatingCount === "number" ? place.userRatingCount : null,
    address: place.formattedAddress ?? null,
    latitude: place.location?.latitude ?? null,
    longitude: place.location?.longitude ?? null,
    phone: place.internationalPhoneNumber ?? place.nationalPhoneNumber ?? null,
    website: safeUrl(place.websiteUri),
    mapsUrl: safeUrl(place.googleMapsUri),
  };
}

export class GooglePlacesVendorDiscoveryService implements VendorDiscoveryService {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  private async call(path: string, init: RequestInit, fields: string): Promise<Response> {
    const key = getServerEnv().GOOGLE_PLACES_API_KEY;
    if (!key) {
      logger.warn("places.not_configured");
      throw unavailable();
    }
    try {
      return await this.fetchImpl(`${BASE}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": fields,
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (error) {
      logger.error("places.request_failed", { path: path.split("/")[1], error });
      throw unavailable();
    }
  }

  async search(input: VendorSearchInput): Promise<VendorSearchResult> {
    const body: Record<string, unknown> = {
      textQuery: input.textQuery,
      pageSize: PAGE_SIZE,
      languageCode: "en",
      regionCode: "IN",
    };
    if (input.near) {
      body.locationBias = {
        circle: {
          center: { latitude: input.near.latitude, longitude: input.near.longitude },
          radius: input.near.radiusMeters,
        },
      };
    }
    if (input.pageToken) body.pageToken = input.pageToken;
    const response = await this.call(
      "/places:searchText",
      { method: "POST", body: JSON.stringify(body) },
      [...PLACE_FIELDS.map((f) => `places.${f}`), "nextPageToken"].join(","),
    );
    if (!response.ok) {
      logger.error("places.search_failed", { status: response.status });
      // An expired or foreign page token is the caller's mistake.
      if (response.status === 400 && input.pageToken) {
        throw new AppError("VALIDATION_ERROR", "Those results have expired. Search again.");
      }
      throw unavailable();
    }
    const json = (await response.json().catch(() => null)) as {
      places?: GooglePlace[];
      nextPageToken?: string;
    } | null;
    if (!json) throw unavailable();
    return {
      places: (json.places ?? []).map(mapPlace).filter((p): p is DiscoveredVendor => p !== null),
      nextPageToken: json.nextPageToken ?? null,
    };
  }

  async getPlaceDetails(googlePlaceId: string): Promise<PlaceDetails | null> {
    if (!PLACE_ID.test(googlePlaceId)) return null;
    const response = await this.call(
      `/places/${encodeURIComponent(googlePlaceId)}?languageCode=en&regionCode=IN`,
      { method: "GET" },
      PLACE_FIELDS.join(","),
    );
    if (response.status === 404 || response.status === 400) return null;
    if (!response.ok) {
      logger.error("places.details_failed", { status: response.status });
      throw unavailable();
    }
    const json = (await response.json().catch(() => null)) as GooglePlace | null;
    if (!json) throw unavailable();
    return mapPlace(json);
  }
}
