import "server-only";

import { AppError } from "@/server/http/app-error";
import { getSessionUser } from "@/modules/auth/service";
import type { PublicUser } from "@/modules/auth/schemas";

import { readSessionToken } from "./cookie";

/**
 * Authentication for Route Handlers. Every protected handler calls this first.
 * The user comes only from the session cookie, never from the request body.
 */
export async function requireUser(request: Request): Promise<PublicUser> {
  const user = await getSessionUser(readSessionToken(request));
  if (!user) throw new AppError("UNAUTHENTICATED");
  return user;
}
