import "server-only";

import mongoose from "mongoose";

import { getServerEnv } from "@/config/env";
import { logger } from "@/server/logging/logger";

/**
 * One cached, reused MongoDB connection per server instance (SYSTEM_DESIGN §55).
 * The promise is stored on `globalThis` so hot reloads in development and
 * concurrent first requests share a single connection pool.
 */

type MongooseCache = { promise: Promise<typeof mongoose> | null };

const globalForMongoose = globalThis as typeof globalThis & { __mmmMongoose?: MongooseCache };
const cache: MongooseCache = (globalForMongoose.__mmmMongoose ??= { promise: null });

export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cache.promise) return cache.promise;

  const { MONGODB_URI, MONGODB_DB_NAME } = getServerEnv();
  if (!MONGODB_URI || !MONGODB_DB_NAME) {
    throw new Error("MONGODB_URI and MONGODB_DB_NAME must be set to use the database.");
  }

  cache.promise = mongoose
    .connect(MONGODB_URI, {
      dbName: MONGODB_DB_NAME,
      // Fail fast instead of queueing operations while disconnected.
      bufferCommands: false,
      serverSelectionTimeoutMS: 10_000,
    })
    .catch((error: unknown) => {
      // Allow the next request to retry; never log the URI (it contains credentials).
      cache.promise = null;
      logger.error("MongoDB connection failed", { error });
      throw error;
    });

  return cache.promise;
}
