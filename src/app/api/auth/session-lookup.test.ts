import { describe, expect, it } from "vitest";

import { leaveCurrentWedding, takeCurrentWedding } from "@/modules/weddings/current-handoff";
import { WeddingModel } from "@/modules/weddings/model";
import type { PublicUser } from "@/modules/auth/schemas";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { POST as createWedding } from "../wedding/route";

import { GET as meGet } from "./me/route";
import { POST as signupPost } from "./signup/route";

setupTestDatabase();

let n = 0;
async function newUser() {
  n += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name: `User ${n}`, email: `lookup${n}@example.com`, password: "strong-password" },
      ip: `10.9.0.${n}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function withWedding(bride: string) {
  const cookie = await newUser();
  const response = await createWedding(
    apiRequest("/api/wedding", {
      cookie,
      body: {
        brideName: bride,
        groomName: "Groom",
        weddingDate: "2099-02-14",
        location: { formattedAddress: "Dehradun, Uttarakhand" },
      },
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookie;
}

const me = async (cookie?: string) =>
  (await (await meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {})).json()) as {
    data: { wedding: { brideName: string } | null; membership: { role: string } | null };
  };

describe("session lookup (session, membership and wedding in one query)", () => {
  it("returns each user's own wedding, never another's", async () => {
    const a = await withWedding("Asha");
    const b = await withWedding("Bina");
    expect((await me(a)).data.wedding?.brideName).toBe("Asha");
    expect((await me(b)).data.wedding?.brideName).toBe("Bina");
  });

  it("returns no wedding for a user without one", async () => {
    const cookie = await newUser();
    const { data } = await me(cookie);
    expect(data.wedding).toBeNull();
    expect(data.membership).toBeNull();
  });

  it("does not return a deleted wedding", async () => {
    const cookie = await withWedding("Chitra");
    await WeddingModel.updateOne({ brideName: "Chitra" }, { $set: { deletedAt: new Date() } });
    expect((await me(cookie)).data.wedding).toBeNull();
  });

  it("rejects a missing or unknown session", async () => {
    const response = await meGet(apiRequest("/api/auth/me", { method: "GET" }), {});
    expect(response.status).toBe(401);
  });
});

describe("current wedding handoff", () => {
  it("is used once, then the database is asked again", () => {
    const user = { id: "x" } as PublicUser;
    expect(takeCurrentWedding(user)).toBeUndefined();
    leaveCurrentWedding(user, null);
    expect(takeCurrentWedding(user)).toBeNull();
    expect(takeCurrentWedding(user)).toBeUndefined();
  });

  it("is keyed by the user object, so other users never see it", () => {
    leaveCurrentWedding({ id: "a" } as PublicUser, null);
    expect(takeCurrentWedding({ id: "a" } as PublicUser)).toBeUndefined();
  });
});
