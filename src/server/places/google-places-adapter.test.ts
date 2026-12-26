import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/env", () => ({
  getServerEnv: () => ({ GOOGLE_PLACES_API_KEY: process.env.TEST_PLACES_KEY }),
}));

import { GooglePlacesVendorDiscoveryService, mapPlace } from "./google-places-adapter";

const place = {
  id: "ChIJabc_123456",
  displayName: { text: " Lens & Light " },
  rating: 4.8,
  userRatingCount: 212,
  formattedAddress: "Rajpur Road, Dehradun",
  location: { latitude: 30.3, longitude: 78.0 },
  nationalPhoneNumber: "098970 11223",
  internationalPhoneNumber: "+91 98970 11223",
  websiteUri: "javascript:alert(1)",
  googleMapsUri: "https://maps.google.com/?cid=1",
};

afterEach(() => {
  delete process.env.TEST_PLACES_KEY;
});

describe("Google Places adapter", () => {
  it("maps only the fields we use and drops unsafe links", () => {
    expect(mapPlace(place)).toEqual({
      googlePlaceId: "ChIJabc_123456",
      name: "Lens & Light",
      rating: 4.8,
      ratingCount: 212,
      address: "Rajpur Road, Dehradun",
      latitude: 30.3,
      longitude: 78.0,
      phone: "+91 98970 11223",
      website: null,
      mapsUrl: "https://maps.google.com/?cid=1",
    });
    expect(mapPlace({ id: "x" })).toBeNull();
  });

  it("sends the key in a header, never in the URL", async () => {
    process.env.TEST_PLACES_KEY = "test-key";
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ places: [place], nextPageToken: "t2" }), { status: 200 }),
    );
    const service = new GooglePlacesVendorDiscoveryService(fetchMock as unknown as typeof fetch);
    const result = await service.search({
      textQuery: "wedding DJs near Dehradun",
      near: { latitude: 30.3, longitude: 78, radiusMeters: 30000 },
    });
    expect(result.nextPageToken).toBe("t2");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect(url).not.toContain("test-key");
    expect((init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("test-key");
    expect(JSON.parse(String(init.body))).toMatchObject({
      textQuery: "wedding DJs near Dehradun",
      locationBias: { circle: { radius: 30000 } },
    });
  });

  it("reports Google failures and a missing key as unavailable", async () => {
    const service = new GooglePlacesVendorDiscoveryService(vi.fn() as unknown as typeof fetch);
    await expect(service.search({ textQuery: "x" })).rejects.toMatchObject({
      code: "EXTERNAL_SERVICE_ERROR",
    });
    process.env.TEST_PLACES_KEY = "k";
    const failing = new GooglePlacesVendorDiscoveryService(
      vi.fn(async () => new Response("{}", { status: 500 })) as unknown as typeof fetch,
    );
    await expect(failing.search({ textQuery: "x" })).rejects.toMatchObject({
      code: "EXTERNAL_SERVICE_ERROR",
    });
    const missing = new GooglePlacesVendorDiscoveryService(
      vi.fn(async () => new Response("{}", { status: 404 })) as unknown as typeof fetch,
    );
    expect(await missing.getPlaceDetails("ChIJunknown_1")).toBeNull();
    expect(await missing.getPlaceDetails("../etc")).toBeNull();
  });
});
