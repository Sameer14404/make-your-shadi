import { describe, expect, it } from "vitest";

import { MembershipModel } from "@/modules/memberships/model";
import { WeddingModel } from "@/modules/weddings/model";
import { todayInTimeZone } from "@/lib/dates";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { POST as loginPost } from "../auth/login/route";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";

import { GET, POST } from "./route";

setupTestDatabase();

const FUTURE = "2099-02-14";
const wedding = {
  brideName: "Princi",
  groomName: "Akshay",
  weddingDate: FUTURE,
  location: { formattedAddress: "Dehradun, Uttarakhand" },
  title: "Akshay ❤️ Princi",
  description: "We are getting married!",
};

let userCount = 0;
async function newUser(name = "Akshay") {
  userCount += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: `user${userCount}@example.com`, password: "strong-password" },
      ip: `10.0.0.${userCount}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

const create = (cookie: string | undefined, body: unknown, origin?: string) =>
  POST(apiRequest("/api/wedding", { body, cookie, ...(origin ? { origin } : {}) }), {});
const get = (cookie?: string) => GET(apiRequest("/api/wedding", { method: "GET", cookie }), {});

describe("POST /api/wedding", () => {
  it("creates the wedding and makes the creator ADMIN", async () => {
    const cookie = await newUser();
    const response = await create(cookie, wedding);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: {
        id: expect.stringMatching(/^[a-f0-9]{24}$/),
        brideName: "Princi",
        groomName: "Akshay",
        weddingDate: FUTURE,
        website: { slug: "princi-akshay-14022099" },
      },
    });

    const stored = await WeddingModel.findOne().lean();
    expect(stored).toMatchObject({
      timeZone: "Asia/Kolkata",
      location: { formattedAddress: "Dehradun, Uttarakhand", city: "Dehradun" },
      website: { theme: "CLASSIC", isPublished: false },
      gallery: { isEnabled: true, guestUploadsEnabled: true },
      livestream: { isEnabled: false },
    });
    expect(stored?.gallery.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const membership = await MembershipModel.findOne().lean();
    expect(membership).toMatchObject({ role: "ADMIN", weddingId: stored?._id });
  });

  it("works with only the required fields", async () => {
    const cookie = await newUser();
    const { title, description, ...required } = wedding;
    void title;
    void description;
    expect((await create(cookie, required)).status).toBe(201);
    const stored = await WeddingModel.findOne().lean();
    expect(stored?.title).toBeUndefined();
    expect(stored?.description).toBeUndefined();
  });

  it("allows only one wedding per user", async () => {
    const cookie = await newUser();
    await create(cookie, wedding);
    const second = await create(cookie, { ...wedding, brideName: "Other" });
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({
      error: { code: "ALREADY_HAS_WEDDING", message: "You already have a wedding." },
    });
    expect(await WeddingModel.countDocuments()).toBe(1);
  });

  it("creates one wedding when the same user submits twice at once", async () => {
    const cookie = await newUser();
    const results = await Promise.all([create(cookie, wedding), create(cookie, wedding)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await WeddingModel.countDocuments()).toBe(1);
    expect(await MembershipModel.countDocuments()).toBe(1);
  });

  it("gives each couple a unique website slug", async () => {
    const first = await create(await newUser(), wedding);
    const second = await create(await newUser(), wedding);
    expect((await first.json()).data.website.slug).toBe("princi-akshay-14022099");
    expect((await second.json()).data.website.slug).toBe("princi-akshay-14022099-2");
  });

  it("returns the documented field errors", async () => {
    const cookie = await newUser();
    const response = await create(cookie, {
      brideName: " ",
      groomName: "",
      weddingDate: "",
      location: { formattedAddress: "" },
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error.details).toEqual({
      brideName: "Enter the bride's name",
      groomName: "Enter the groom's name",
      weddingDate: "Choose your wedding date",
      "location.formattedAddress": "Enter your city",
    });
    expect(await WeddingModel.countDocuments()).toBe(0);
  });

  it("rejects dates before today in the wedding's time zone", async () => {
    const cookie = await newUser();
    const response = await create(cookie, { ...wedding, weddingDate: "2020-01-01" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.details).toEqual({
      weddingDate: "Choose a date from today onwards",
    });
    const today = todayInTimeZone("Asia/Kolkata");
    expect((await create(cookie, { ...wedding, weddingDate: today })).status).toBe(201);
  });

  it("rejects impossible dates and unknown time zones", async () => {
    const cookie = await newUser();
    expect((await create(cookie, { ...wedding, weddingDate: "2099-02-30" })).status).toBe(400);
    expect((await create(cookie, { ...wedding, timeZone: "Mars/Base" })).status).toBe(400);
  });

  it("never accepts a weddingId, role or slug from the client", async () => {
    const cookie = await newUser();
    for (const extra of [
      { weddingId: "a".repeat(24) },
      { role: "ADMIN" },
      { website: { slug: "mine" } },
      { gallery: { token: "x" } },
    ]) {
      expect((await create(cookie, { ...wedding, ...extra })).status).toBe(400);
    }
    expect(await WeddingModel.countDocuments()).toBe(0);
  });

  it("requires sign-in and same-origin requests", async () => {
    expect((await create(undefined, wedding)).status).toBe(401);
    const cookie = await newUser();
    expect((await create(cookie, wedding, "https://evil.example")).status).toBe(403);
    expect(await WeddingModel.countDocuments()).toBe(0);
  });
});

describe("GET /api/wedding", () => {
  it("returns the signed-in user's wedding without the gallery token", async () => {
    const cookie = await newUser();
    await create(cookie, wedding);
    const response = await get(cookie);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data).toMatchObject({
      brideName: "Princi",
      groomName: "Akshay",
      title: "Akshay ❤️ Princi",
      weddingDate: FUTURE,
      timeZone: "Asia/Kolkata",
      location: { formattedAddress: "Dehradun, Uttarakhand", city: "Dehradun" },
      website: { slug: "princi-akshay-14022099", theme: "CLASSIC", isPublished: false },
      gallery: { isEnabled: true, guestUploadsEnabled: true },
      livestream: { youtubeUrl: null, isEnabled: false },
    });
    const stored = await WeddingModel.findOne().lean();
    expect(JSON.stringify(body)).not.toContain(stored!.gallery.token);
  });

  it("returns 404 before the user has a wedding, and 401 when signed out", async () => {
    expect((await get(await newUser())).status).toBe(404);
    expect((await get()).status).toBe(401);
  });

  it("keeps weddings apart: each user sees only their own", async () => {
    const akshay = await newUser("Akshay");
    const rahul = await newUser("Rahul");
    await create(akshay, wedding);
    await create(rahul, { ...wedding, brideName: "Priya", groomName: "Rahul" });
    expect((await (await get(akshay)).json()).data.brideName).toBe("Princi");
    expect((await (await get(rahul)).json()).data.brideName).toBe("Priya");
    // A third user with no membership sees neither.
    expect((await get(await newUser("Meera"))).status).toBe(404);
  });

  it("ignores a weddingId in the query string", async () => {
    const akshay = await newUser();
    await create(akshay, wedding);
    const otherId = (await WeddingModel.findOne().lean())!._id.toString();
    const stranger = await newUser();
    const response = await GET(
      apiRequest(`/api/wedding?weddingId=${otherId}`, { method: "GET", cookie: stranger }),
      {},
    );
    expect(response.status).toBe(404);
  });
});

describe("auth responses know about the wedding", () => {
  it("login returns hasWedding and /me returns the membership and wedding", async () => {
    userCount += 1;
    const email = `user${userCount}@example.com`;
    const signup = await signupPost(
      apiRequest("/api/auth/signup", {
        body: { name: "Akshay", email, password: "strong-password" },
        ip: "10.1.0.1",
      }),
      {},
    );
    const cookie = cookieFrom(signup);
    await create(cookie, wedding);

    const login = await loginPost(
      apiRequest("/api/auth/login", {
        body: { email, password: "strong-password" },
        ip: "10.1.0.2",
      }),
      {},
    );
    expect((await login.json()).data.hasWedding).toBe(true);

    const me = await (
      await meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {})
    ).json();
    expect(me.data).toMatchObject({
      membership: { role: "ADMIN" },
      wedding: { brideName: "Princi", groomName: "Akshay", weddingDate: FUTURE },
    });
  });
});
