import { createHash } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetServerEnvCache } from "@/config/env";

import { TEST_ENV } from "../../../tests/helpers/test-database";

import { CloudinaryPhotoStorage, deliverySignature, signParams } from "./cloudinary-adapter";

const ENV = {
  ...TEST_ENV,
  MONGODB_URI: "mongodb://127.0.0.1:27017",
  CLOUDINARY_CLOUD_NAME: "demo",
  CLOUDINARY_API_KEY: "1234",
  CLOUDINARY_API_SECRET: "abcd",
};

beforeEach(() => {
  Object.assign(process.env, ENV);
  resetServerEnvCache();
});

afterEach(() => {
  for (const key of Object.keys(ENV)) {
    if (key.startsWith("CLOUDINARY_")) delete process.env[key];
  }
  resetServerEnvCache();
  vi.unstubAllGlobals();
});

describe("Cloudinary signing", () => {
  it("matches Cloudinary's documented upload signature example", () => {
    const signature = signParams(
      {
        eager: "w_400,h_300,c_pad|w_260,h_200,c_crop",
        public_id: "sample_image",
        timestamp: "1315060510",
      },
      "abcd",
    );
    expect(signature).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("signs an authenticated, no-overwrite upload limited to photo formats", () => {
    const signed = new CloudinaryPhotoStorage().signUpload({
      objectKey: "weddings/w1/photos/p1",
      formats: ["jpg", "png"],
    });
    expect(signed.uploadUrl).toBe("https://api.cloudinary.com/v1_1/demo/image/upload");
    const { api_key, signature, ...params } = signed.fields;
    expect(api_key).toBe("1234");
    expect(params).toMatchObject({
      allowed_formats: "jpg,png",
      overwrite: "false",
      public_id: "weddings/w1/photos/p1",
      type: "authenticated",
    });
    expect(signature).toBe(signParams(params, "abcd"));
    expect(signed.expiresAt.getTime() - Date.now()).toBeGreaterThan(59 * 60 * 1000);
  });

  it("accepts only receipts signed with the secret", () => {
    const storage = new CloudinaryPhotoStorage();
    const real = createHash("sha1")
      .update("public_id=weddings/w1/photos/p1&version=17abcd")
      .digest("hex");
    expect(
      storage.verifyUpload({ objectKey: "weddings/w1/photos/p1", version: "17", signature: real }),
    ).toBe(true);
    expect(
      storage.verifyUpload({ objectKey: "weddings/w1/photos/p2", version: "17", signature: real }),
    ).toBe(false);
    expect(
      storage.verifyUpload({ objectKey: "weddings/w1/photos/p1", version: "17", signature: "x" }),
    ).toBe(false);
  });

  it("builds signed delivery URLs for each size, and safe download names", () => {
    const storage = new CloudinaryPhotoStorage();
    const thumb = storage.imageUrl({
      objectKey: "weddings/w1/photos/p1",
      format: "heic",
      variant: "thumb",
    });
    const path = "c_fill,w_480,h_480,q_auto,f_auto/weddings/w1/photos/p1.heic";
    expect(thumb).toBe(
      `https://res.cloudinary.com/demo/image/authenticated/${deliverySignature(path, "abcd")}/${path}`,
    );
    expect(deliverySignature(path, "abcd")).toMatch(/^s--[A-Za-z0-9_-]{8}--$/);
    const download = storage.imageUrl({
      objectKey: "weddings/w1/photos/p1",
      format: "jpg",
      variant: "download",
      downloadName: "Haldi & Mehendi/../x",
    });
    expect(download).toContain("/fl_attachment:Haldi-Mehendi-x/weddings/w1/photos/p1.jpg");
  });

  it("treats a missing image as deleted and reports an outage as 503", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ result: "not found" }));
    vi.stubGlobal("fetch", fetchMock);
    await new CloudinaryPhotoStorage().deleteImage("weddings/w1/photos/p1");
    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get("type")).toBe("authenticated");
    expect(body.get("public_id")).toBe("weddings/w1/photos/p1");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    await expect(new CloudinaryPhotoStorage().deleteImage("k")).rejects.toMatchObject({
      code: "EXTERNAL_SERVICE_ERROR",
    });
  });

  it("says photo storage isn't set up when the keys are missing", () => {
    delete process.env.CLOUDINARY_API_SECRET;
    resetServerEnvCache();
    expect(() =>
      new CloudinaryPhotoStorage().signUpload({ objectKey: "k", formats: ["jpg"] }),
    ).toThrow("Photo storage isn't set up yet.");
  });
});
