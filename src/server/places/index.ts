import "server-only";

import { GooglePlacesVendorDiscoveryService } from "./google-places-adapter";
import type { VendorDiscoveryService } from "./vendor-discovery-service";

export type {
  DiscoveredVendor,
  PlaceDetails,
  VendorDiscoveryService,
  VendorSearchResult,
} from "./vendor-discovery-service";

let service: VendorDiscoveryService | undefined;

/** The app's vendor discovery service. Tests replace this module with a fake. */
export function getVendorDiscoveryService(): VendorDiscoveryService {
  service ??= new GooglePlacesVendorDiscoveryService();
  return service;
}
