import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll } from "vitest";

import { resetServerEnvCache } from "@/config/env";
import { connectToDatabase } from "@/server/db/mongoose";

/**
 * Runs the test file against a throwaway in-memory MongoDB (DECISIONS #17).
 * It is a one-node replica set because wedding creation uses a transaction.
 * Never touches Atlas. Collections are emptied after every test, and every
 * registered model's indexes are built first, so unique and TTL rules apply.
 *
 * The first run downloads a MongoDB binary into ~/.cache, so allow time.
 */

export const TEST_ENV = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  MONGODB_DB_NAME: "mmm-test",
  AUTH_TOKEN_PEPPER: "test-pepper-0123456789-abcdefghijklmnop",
} as const;

export function setupTestDatabase(): void {
  let server: MongoMemoryReplSet | undefined;

  beforeAll(async () => {
    server = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    Object.assign(process.env, TEST_ENV, { MONGODB_URI: server.getUri() });
    resetServerEnvCache();
    await connectToDatabase();
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  }, 180_000);

  afterEach(async () => {
    const collections = await mongoose.connection.db?.collections();
    await Promise.all((collections ?? []).map((collection) => collection.deleteMany({})));
  });

  afterAll(async () => {
    await mongoose.disconnect();
    const cache = (globalThis as { __mmmMongoose?: { promise: unknown } }).__mmmMongoose;
    if (cache) cache.promise = null;
    await server?.stop();
    resetServerEnvCache();
  });
}

type JsonRequestOptions = {
  method?: string;
  body?: unknown;
  cookie?: string;
  origin?: string | null;
  ip?: string;
};

/** A browser-like same-origin request to the app. */
export function apiRequest(path: string, options: JsonRequestOptions = {}): Request {
  const { method = "POST", body, cookie, origin = TEST_ENV.NEXT_PUBLIC_APP_URL, ip } = options;
  const headers = new Headers();
  if (body !== undefined) headers.set("content-type", "application/json");
  if (cookie) headers.set("cookie", cookie);
  if (origin) headers.set("origin", origin);
  if (ip) headers.set("x-forwarded-for", ip);
  return new Request(new URL(path, TEST_ENV.NEXT_PUBLIC_APP_URL), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** `name=value` from a response's Set-Cookie header, ready for a Cookie header. */
export function cookieFrom(response: Response): string {
  const header = response.headers.get("set-cookie");
  if (!header) throw new Error("response has no Set-Cookie header");
  return header.split(";")[0];
}
