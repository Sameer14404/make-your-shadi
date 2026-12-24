/**
 * Vendor discovery abstraction (SYSTEM_DESIGN §33–§36, §69, §89). Requests go
 * from the backend only. The browser never calls Google Places directly.
 */

export type VendorSearchInput = {
  category: string;
  query?: string;
  latitude: number;
  longitude: number;
};

/** Only the fields the UI needs (API_DESIGN §66). */
export type DiscoveredVendor = {
  googlePlaceId: string;
  name: string;
  rating: number | null;
  ratingCount: number | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type PlaceDetails = DiscoveredVendor & {
  phone: string | null;
  website: string | null;
};

export interface VendorDiscoveryService {
  search(input: VendorSearchInput): Promise<DiscoveredVendor[]>;
  getPlaceDetails(googlePlaceId: string): Promise<PlaceDetails | null>;
}
