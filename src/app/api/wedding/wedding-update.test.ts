import { Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { MembershipModel } from "@/modules/memberships/model";
import { WeddingModel } from "@/modules/weddings/model";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";

import { GET, PATCH, POST } from "./route";

setupTestDatabase();

const wedding = {
  brideName: "Princi",
  groomName: "Akshay",
  weddingDate: "2099-02-14",
  location: { formattedAddress: "Dehradun, Uttarakhand" },
  title: "Akshay ❤️ Princi",
  description: "We are getting married!",
};

let userCount = 0;
async function newUser() {
  userCount += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name: "User", email: `editor${userCount}@example.com`, password: "strong-password" },
      ip: `10.1.0.${userCount}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function userId(cookie: string) {
  const body = await (
    await meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {})
  ).json();
  return new Types.ObjectId(body.data.user.id as string);
}

/** A signed-in admin with a wedding. */
async function admin(details: Record<string, unknown> = wedding) {
  const cookie = await newUser();
  const created = await POST(apiRequest("/api/wedding", { body: details, cookie }), {});
  expect(created.status).toBe(201);
  const { data } = await created.json();
  return { cookie, weddingId: new Types.ObjectId(data.id as string), slug: data.website.slug };
}

const patch = (cookie: string | undefined, body: unknown, extra: { origin?: string } = {}) =>
  PATCH(apiRequest("/api/wedding", { method: "PATCH", body, cookie, ...extra }), {});

describe("PATCH /api/wedding", () => {
  it("updates any subset of the details and returns the wedding", async () => {
    const { cookie } = await admin();
    const response = await patch(cookie, {
      brideName: "Princi Sharma",
      weddingDate: "2099-03-01",
      location: { formattedAddress: "Mussoorie, Uttarakhand" },
      description: "See you in the hills!",
    });
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data).toMatchObject({
      brideName: "Princi Sharma",
      groomName: "Akshay",
      weddingDate: "2099-03-01",
      location: { formattedAddress: "Mussoorie, Uttarakhand", city: "Mussoorie" },
      title: "Akshay ❤️ Princi",
      description: "See you in the hills!",
    });
    expect(JSON.stringify(data)).not.toContain("token");
  });

  it("never changes the website slug, even when names and date change", async () => {
    const { cookie, slug } = await admin();
    await patch(cookie, { brideName: "Riya", groomName: "Kabir", weddingDate: "2099-12-01" });
    const stored = await WeddingModel.findOne().lean();
    expect(stored?.website.slug).toBe(slug);
    expect(slug).toBe("princi-akshay-14022099");
  });

  it("clears the title and note with an empty string or null", async () => {
    const { cookie } = await admin();
    const { data } = await (await patch(cookie, { title: "", description: null })).json();
    expect(data.title).toBeNull();
    expect(data.description).toBeNull();
    const stored = await WeddingModel.findOne().lean();
    expect(stored).not.toHaveProperty("title");
    expect(stored).not.toHaveProperty("description");
  });

  it("replaces the location whole, dropping stale map data", async () => {
    const { cookie, weddingId } = await admin();
    await WeddingModel.updateOne(
      { _id: weddingId },
      { $set: { "location.googlePlaceId": "old-place", "location.latitude": 30.3 } },
    );
    const { data } = await (
      await patch(cookie, { location: { formattedAddress: "Jaipur, Rajasthan" } })
    ).json();
    expect(data.location).toEqual({ formattedAddress: "Jaipur, Rajasthan", city: "Jaipur" });
  });

  it("rejects moving the date into the past", async () => {
    const { cookie } = await admin();
    const response = await patch(cookie, { weddingDate: "2020-01-01" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.details).toEqual({
      weddingDate: "Choose a date from today onwards",
    });
  });

  it("still saves other details after the wedding date has passed", async () => {
    const { cookie, weddingId } = await admin();
    await WeddingModel.updateOne({ _id: weddingId }, { $set: { weddingDate: "2020-01-01" } });
    const response = await patch(cookie, { weddingDate: "2020-01-01", title: "Married!" });
    expect(response.status).toBe(200);
    expect((await response.json()).data.title).toBe("Married!");
  });

  it("validates fields with the same messages as onboarding", async () => {
    const { cookie } = await admin();
    const response = await patch(cookie, {
      brideName: "  ",
      weddingDate: "2099-02-30",
      location: { formattedAddress: "" },
      title: "x".repeat(101),
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error.details).toMatchObject({
      brideName: "Enter the bride's name",
      weddingDate: "Choose a valid date",
      "location.formattedAddress": "Enter your city",
      title: "Use 100 characters or fewer",
    });
  });

  it("rejects an empty update", async () => {
    const { cookie } = await admin();
    expect((await patch(cookie, {})).status).toBe(400);
  });

  it.each([
    ["weddingId", { weddingId: new Types.ObjectId().toString(), title: "x" }],
    ["website slug", { website: { slug: "taken" } }],
    ["gallery", { gallery: { isEnabled: false } }],
    ["time zone", { timeZone: "Europe/London" }],
  ])("rejects a client-supplied %s", async (_label, body) => {
    const { cookie } = await admin();
    expect((await patch(cookie, body)).status).toBe(400);
  });

  it("lets a MANAGER edit the wedding", async () => {
    const { weddingId } = await admin();
    const manager = await newUser();
    await MembershipModel.create({
      userId: await userId(manager),
      weddingId,
      role: "MANAGER",
      joinedAt: new Date(),
    });
    const response = await patch(manager, { title: "Edited by family" });
    expect(response.status).toBe(200);
    expect((await WeddingModel.findById(weddingId).lean())?.title).toBe("Edited by family");
  });

  it("only ever changes the caller's own wedding", async () => {
    const a = await admin();
    const b = await admin({ ...wedding, brideName: "Riya", groomName: "Kabir" });
    await patch(b.cookie, { title: "Kabir ❤️ Riya" });
    expect((await WeddingModel.findById(a.weddingId).lean())?.title).toBe("Akshay ❤️ Princi");
    expect((await WeddingModel.findById(b.weddingId).lean())?.title).toBe("Kabir ❤️ Riya");

    const seen = await (
      await GET(apiRequest("/api/wedding", { method: "GET", cookie: a.cookie }), {})
    ).json();
    expect(seen.data.title).toBe("Akshay ❤️ Princi");
  });

  it("returns 404 for a user without a wedding", async () => {
    const cookie = await newUser();
    expect((await patch(cookie, { title: "x" })).status).toBe(404);
  });

  it("returns 404 once the wedding is deleted", async () => {
    const { cookie, weddingId } = await admin();
    await WeddingModel.updateOne({ _id: weddingId }, { $set: { deletedAt: new Date() } });
    expect((await patch(cookie, { title: "x" })).status).toBe(404);
  });

  it("requires sign-in and a same-origin request", async () => {
    expect((await patch(undefined, { title: "x" })).status).toBe(401);
    const { cookie } = await admin();
    expect((await patch(cookie, { title: "x" }, { origin: "https://evil.example" })).status).toBe(
      403,
    );
  });
});
