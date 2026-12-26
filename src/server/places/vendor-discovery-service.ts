/**
 * Vendor discovery abstraction (SYSTEM_DESIGN §33–§36, §69, §89). Requests go
 * from the backend only. The browser never calls Google Places directly.
 */

export type VendorSearchInput = {
  /** Free text, e.g. "wedding photographers near Dehradun, Uttarakhand". */
  textQuery: string;
  /** Biases results towards this point when known (DECISIONS #40). */
  near?: { latitude: number; longitude: number; radiusMeters: number };
  pageToken?: string;
};

/** Only the fields the UI needs (API_DESIGN §66, DECISIONS #40). */
export type DiscoveredVendor = {
  googlePlaceId: string;
  name: string;
  rating: number | null;
  ratingCount: number | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  website: string | null;
  mapsUrl: string | null;
};

export type VendorSearchResult = { places: DiscoveredVendor[]; nextPageToken: string | null };

export type PlaceDetails = DiscoveredVendor;

export interface VendorDiscoveryService {
  search(input: VendorSearchInput): Promise<VendorSearchResult>;
  /** null when Google doesn't know the place. */
  getPlaceDetails(googlePlaceId: string): Promise<PlaceDetails | null>;
}
