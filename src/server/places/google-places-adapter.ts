import "server-only";

import { AppError } from "@/server/http/app-error";

import type { VendorDiscoveryService } from "./vendor-discovery-service";

/**
 * Google Places adapter: a stub until vendor discovery (step 8). Not called
 * anywhere yet. Failures must surface as EXTERNAL_SERVICE_ERROR with the message
 * "Vendor discovery is temporarily unavailable." (API_DESIGN §103).
 */
export class GooglePlacesVendorDiscoveryService implements VendorDiscoveryService {
  async search(): Promise<never> {
    throw new AppError("INTERNAL_ERROR", "Vendor discovery is not implemented yet");
  }

  async getPlaceDetails(): Promise<never> {
    throw new AppError("INTERNAL_ERROR", "Vendor discovery is not implemented yet");
  }
}
