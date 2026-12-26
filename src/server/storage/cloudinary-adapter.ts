import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

import { getServerEnv } from "@/config/env";
import { AppError } from "@/server/http/app-error";
import { logger } from "@/server/logging/logger";

import type { ImageVariant, PhotoStorage, SignedUpload, UploadReceipt } from "./storage-service";

/**
 * Cloudinary through its plain HTTP APIs, no SDK (DECISIONS #37).
 *
 * - Photos are stored with `type=authenticated`: they can only be fetched
 *   through URLs signed with the API secret, so they can't be guessed, listed
 *   or resized by anyone else.
 * - Uploads are signed here and posted by the browser. Cloudinary accepts a
 *   signature for one hour; `overwrite=false` stops a replayed signature from
 *   replacing a photo, and `allowed_formats` refuses other file types.
 */

const API_BASE = "https://api.cloudinary.com/v1_1";
const DELIVERY_BASE = "https://res.cloudinary.com";
/** Cloudinary's own limit on how long an upload signature stays valid. */
export const UPLOAD_SIGNATURE_SECONDS = 60 * 60;

const TRANSFORMATIONS: Record<Exclude<ImageVariant, "download">, string> = {
  thumb: "c_fill,w_480,h_480,q_auto,f_auto",
  view: "c_limit,w_1800,h_1800,q_auto,f_auto",
};

type Credentials = { cloudName: string; apiKey: string; apiSecret: string };

function credentials(): Credentials {
  const env = getServerEnv();
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    throw new AppError("EXTERNAL_SERVICE_ERROR", "Photo storage isn't set up yet.");
  }
  return {
    cloudName: encodeURIComponent(env.CLOUDINARY_CLOUD_NAME),
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
  };
}

/** Upload/Admin API signature: sorted `k=v` pairs joined by `&`, plus the secret, SHA-1 hex. */
export function signParams(params: Record<string, string>, apiSecret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  return createHash("sha1")
    .update(toSign + apiSecret)
    .digest("hex");
}

/** Delivery URL signature: `s--` + 8 url-safe base64 chars of SHA-1(path + secret) + `--`. */
export function deliverySignature(path: string, apiSecret: string): string {
  const digest = createHash("sha1")
    .update(path + apiSecret)
    .digest("base64url");
  return `s--${digest.slice(0, 8)}--`;
}

/** Only letters, digits, dashes and underscores survive in a download name. */
function safeName(name: string): string {
  return (
    name
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "photo"
  );
}

export class CloudinaryPhotoStorage implements PhotoStorage {
  signUpload({
    objectKey,
    formats,
  }: {
    objectKey: string;
    formats: readonly string[];
  }): SignedUpload {
    const { cloudName, apiKey, apiSecret } = credentials();
    const timestamp = Math.floor(Date.now() / 1000);
    const signed = {
      allowed_formats: formats.join(","),
      overwrite: "false",
      public_id: objectKey,
      timestamp: String(timestamp),
      type: "authenticated",
    };
    return {
      uploadUrl: `${API_BASE}/${cloudName}/image/upload`,
      fields: { ...signed, api_key: apiKey, signature: signParams(signed, apiSecret) },
      expiresAt: new Date((timestamp + UPLOAD_SIGNATURE_SECONDS) * 1000),
    };
  }

  /**
   * Cloudinary signs each upload response over `public_id` and `version` with
   * the API secret, so a receipt can't be invented by the browser. Checking it
   * here avoids an Admin API call (and its hourly quota) per photo.
   */
  verifyUpload({ objectKey, version, signature }: UploadReceipt): boolean {
    const { apiSecret } = credentials();
    const expected = signParams({ public_id: objectKey, version }, apiSecret);
    const given = Buffer.from(signature);
    const wanted = Buffer.from(expected);
    return given.length === wanted.length && timingSafeEqual(given, wanted);
  }

  imageUrl({
    objectKey,
    format,
    variant,
    downloadName,
  }: {
    objectKey: string;
    format: string;
    variant: ImageVariant;
    downloadName?: string;
  }): string {
    const { cloudName, apiSecret } = credentials();
    const transformation =
      variant === "download"
        ? `fl_attachment:${safeName(downloadName ?? "photo")}`
        : TRANSFORMATIONS[variant];
    const path = `${transformation}/${objectKey}.${format}`;
    return `${DELIVERY_BASE}/${cloudName}/image/authenticated/${deliverySignature(path, apiSecret)}/${path}`;
  }

  async deleteImage(objectKey: string): Promise<void> {
    const { cloudName, apiKey, apiSecret } = credentials();
    const signed = {
      invalidate: "true",
      public_id: objectKey,
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: "authenticated",
    };
    const response = await fetch(`${API_BASE}/${cloudName}/image/destroy`, {
      method: "POST",
      body: new URLSearchParams({
        ...signed,
        api_key: apiKey,
        signature: signParams(signed, apiSecret),
      }),
      cache: "no-store",
    }).catch(() => null);
    if (!response?.ok) throw unavailable("delete a photo", response?.status);
    const { result } = (await response.json()) as { result?: string };
    if (result !== "ok" && result !== "not found") throw unavailable("delete a photo");
  }
}

function unavailable(action: string, status?: number): AppError {
  logger.warn("cloudinary request failed", { action, status });
  return new AppError(
    "EXTERNAL_SERVICE_ERROR",
    "Photo storage isn't responding right now. Please try again.",
  );
}
