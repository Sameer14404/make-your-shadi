// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DiscoveryResult, VendorView } from "@/modules/vendors/schemas";

import { VendorsView } from "./vendors-view";

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/vendors" }));

const caterer: VendorView = {
  id: "a".repeat(24),
  name: "Shree Caterers",
  category: "CATERER",
  contactPerson: "Rohit",
  phone: "+91 98110 44210",
  email: null,
  address: null,
  website: "https://shree.in/",
  totalAgreedCostPaise: 42_000_000,
  spentPaise: 24_000_000,
  events: [{ id: "e".repeat(24), name: "Sangeet" }],
  notes: null,
  source: "MANUAL",
  googlePlaceId: null,
  archivedAt: null,
  createdAt: "2026-12-26T00:00:00.000Z",
  version: 0,
};
const result: DiscoveryResult = {
  googlePlaceId: "ChIJlens_and_light_01",
  name: "Lens & Light Studio",
  rating: 4.8,
  ratingCount: 212,
  address: "Rajpur Road, Dehradun",
  phone: "+91 98970 11223",
  website: "https://lensandlight.in/",
  mapsUrl: "https://maps.google.com/?cid=1",
  distanceKm: 3.2,
  inMyVendors: false,
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const show = (vendors: VendorView[]) =>
  render(
    <VendorsView
      initialVendors={vendors}
      initialTotals={{ count: vendors.length, agreedPaise: 42_000_000, spentPaise: 24_000_000 }}
      events={[{ id: "e".repeat(24), name: "Sangeet", startsAt: "2027-02-13T13:00:00.000Z" }]}
      near="Dehradun, Uttarakhand"
      categories={[
        { value: "PHOTOGRAPHER", label: "Photographers" },
        { value: "DJ", label: "DJs" },
      ]}
    />,
  );

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("VendorsView", () => {
  it("shows vendors with agreed and spent amounts, never a booking button", () => {
    show([caterer]);
    expect(screen.getByRole("region", { name: "Vendor totals" })).toHaveTextContent("₹4,20,000");
    const card = within(screen.getByRole("list", { name: "My vendors" })).getByRole("listitem");
    expect(card).toHaveTextContent("Shree Caterers");
    expect(card).toHaveTextContent("Agreed: ₹4,20,000");
    expect(card).toHaveTextContent("Spent: ₹2,40,000");
    expect(within(card).getByRole("link", { name: /98110/ })).toHaveAttribute(
      "href",
      "tel:+919811044210",
    );
    expect(screen.queryByText(/book now|pay now/i)).toBeNull();
  });

  it("shows the empty state", () => {
    show([]);
    expect(screen.getByText("No vendors yet")).toBeInTheDocument();
  });

  it("searches near the wedding and adds a result through the server", async () => {
    show([]);
    fireEvent.click(screen.getByRole("tab", { name: /Discover nearby/ }));
    expect(screen.getByText("What are you looking for?")).toBeInTheDocument();
    fetchMock.mockImplementationOnce(async () =>
      json(200, {
        data: {
          results: [result],
          nextPageToken: null,
          heading: "Wedding photographers near Dehradun, Uttarakhand",
          near: "Dehradun, Uttarakhand",
        },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Photographers/ }));
    expect(
      await screen.findByText("Wedding photographers near Dehradun, Uttarakhand"),
    ).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[0]![0])).toBe(
      "/api/vendor-discovery/search?category=PHOTOGRAPHER",
    );
    expect(screen.getByText(/3.2 km away/)).toBeInTheDocument();
    expect(screen.getByText("Powered by Google")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add Lens & Light Studio to my vendors" }));
    const dialog = screen.getByRole("dialog", { name: "Add to my vendors" });
    expect(within(dialog).getByLabelText("Vendor name")).toHaveValue("Lens & Light Studio");
    const saved: VendorView = {
      ...caterer,
      id: "b".repeat(24),
      name: "Lens & Light Studio",
      category: "PHOTOGRAPHER",
      source: "GOOGLE_PLACES",
      googlePlaceId: result.googlePlaceId,
      events: [],
      spentPaise: 0,
      totalAgreedCostPaise: null,
    };
    fetchMock.mockImplementationOnce(async () => json(201, { data: saved }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save vendor" }));
    expect(
      await screen.findByText("Lens & Light Studio added to your vendors"),
    ).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe("/api/vendors/from-place");
    expect(JSON.parse(String(init.body))).toMatchObject({
      googlePlaceId: result.googlePlaceId,
      category: "PHOTOGRAPHER",
    });
    expect(screen.getByText("In your vendors")).toBeInTheDocument();
  });

  it("reuses a search already run on the page instead of calling Google again", async () => {
    show([]);
    fireEvent.click(screen.getByRole("tab", { name: /Discover nearby/ }));
    fetchMock.mockImplementation(async (url: string) =>
      json(200, {
        data: {
          results: [result],
          nextPageToken: null,
          heading: url.includes("DJ")
            ? "Wedding DJs near Dehradun"
            : "Wedding photographers near Dehradun",
          near: "Dehradun",
        },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Photographers/ }));
    expect(await screen.findByText("Wedding photographers near Dehradun")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /DJs/ }));
    expect(await screen.findByText("Wedding DJs near Dehradun")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Photographers/ }));
    expect(await screen.findByText("Wedding photographers near Dehradun")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows the daily limit message", async () => {
    show([]);
    fireEvent.click(screen.getByRole("tab", { name: /Discover nearby/ }));
    fetchMock.mockImplementationOnce(async () =>
      json(429, {
        error: {
          code: "DISCOVERY_DAILY_LIMIT",
          message:
            "Vendor search has reached today's limit. Please try again tomorrow, or add vendors yourself.",
        },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /DJs/ }));
    expect(await screen.findByText(/reached today's limit/)).toBeInTheDocument();
  });

  it("says when vendor search is unavailable", async () => {
    show([caterer]);
    fireEvent.click(screen.getByRole("tab", { name: /Discover nearby/ }));
    fetchMock.mockImplementationOnce(async () =>
      json(503, { error: { code: "EXTERNAL_SERVICE_ERROR", message: "x" } }),
    );
    fireEvent.click(screen.getByRole("button", { name: /DJs/ }));
    expect(await screen.findByText("Vendor search isn't available right now")).toBeInTheDocument();
  });

  it("validates the form and archives after asking", async () => {
    show([caterer]);
    fireEvent.click(screen.getByRole("button", { name: /^Add vendor$/ }));
    const dialog = screen.getByRole("dialog", { name: "Add vendor" });
    fireEvent.change(within(dialog).getByLabelText("Email (optional)"), {
      target: { value: "nope" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save vendor" }));
    expect(dialog).toHaveTextContent("Please enter the vendor's name.");
    expect(dialog).toHaveTextContent("Enter a valid email address.");
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    fireEvent.click(screen.getByRole("button", { name: "Actions for Shree Caterers" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Archive" }));
    fetchMock.mockImplementationOnce(async () => json(200, { success: true }));
    fireEvent.click(screen.getByRole("button", { name: "Archive vendor" }));
    expect(await screen.findByText("Vendor archived")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Archived (1)")).toBeInTheDocument());
  });
});
