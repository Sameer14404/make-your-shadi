import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";

import { getSessionUser } from "@/modules/auth/service";
import type { PublicUser } from "@/modules/auth/schemas";

import { sessionCookieName } from "./cookie";

/**
 * Session lookup for Server Components. Reading cookies makes the caller
 * request-time, so render it inside a <Suspense> boundary (Cache Components).
 *
 * `hadCookie` tells "never signed in" apart from "signed in, but the session
 * expired or was revoked", so pages can show the session-expired message.
 */
export async function readServerSession(): Promise<{
  user: PublicUser | null;
  hadCookie: boolean;
}> {
  return readOnce();
}

/** Once per request: the shared frame and the page reuse one lookup. */
const readOnce = cache(async (): Promise<{ user: PublicUser | null; hadCookie: boolean }> => {
  // Session checks compare expiry with the current time, so they are always
  // request-time work, never part of a prerender.
  await connection();
  const token = (await cookies()).get(sessionCookieName())?.value || undefined;
  return { user: await getSessionUser(token), hadCookie: token !== undefined };
});
