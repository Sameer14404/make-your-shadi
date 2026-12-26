import "server-only";

import { getServerEnv } from "@/config/env";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "@/server/auth/password";
import { generateToken, hashToken } from "@/server/auth/tokens";
import { AppError } from "@/server/http/app-error";
import { AUTH_RATE_LIMITS, enforceRateLimits } from "@/server/rate-limit/rate-limiter";
import type { UserDocument } from "@/modules/users/model";
import { leaveCurrentWedding } from "@/modules/weddings/current-handoff";
import { getCurrentWedding, hasWedding } from "@/modules/weddings/service";
import {
  createUser,
  deleteUserById,
  findUserByEmail,
  isDuplicateKeyError,
} from "@/modules/users/repository";

import {
  type AuthResponse,
  type LoginInput,
  type MeResponse,
  type PublicUser,
  type SignupInput,
  normalizeEmail,
} from "./schemas";
import { createSession, deleteSession, findActiveSessionUser } from "./session-repository";

/**
 * Accounts and sessions (API_DESIGN §11–§14, SYSTEM_DESIGN §8–§11).
 * Route Handlers call these after Zod validation; cookies are set by the caller.
 */

export const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";
export const EMAIL_EXISTS_MESSAGE = "An account with this email already exists.";

/** Raw tokens from `generateToken()` are 43 base64url characters. */
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

export type NewSession = { token: string; expiresAt: Date };
export type AuthResult = AuthResponse & { session: NewSession };
export type RequestContext = {
  ip: string;
  now?: Date;
  /** The raw session token from the request's cookie, if any: ended on login. */
  previousSessionToken?: string;
};

export function toPublicUser(user: UserDocument): PublicUser {
  return { id: user._id.toString(), name: user.name, email: user.email };
}

async function startSession(user: UserDocument, now: Date): Promise<NewSession> {
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + getServerEnv().SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await createSession({ userId: user._id, tokenHash: hashToken(token), expiresAt });
  return { token, expiresAt };
}

export async function signup(input: SignupInput, context: RequestContext): Promise<AuthResult> {
  const now = context.now ?? new Date();
  await enforceRateLimits([[AUTH_RATE_LIMITS.signupPerIp, context.ip]], now);

  const emailNormalized = normalizeEmail(input.email);
  // The docs accept that signup reveals an existing account (API_DESIGN §11).
  if (await findUserByEmail(emailNormalized)) throw emailExists();

  const passwordHash = await hashPassword(input.password);
  let user: UserDocument;
  try {
    user = await createUser({
      name: input.name,
      email: input.email.trim(),
      emailNormalized,
      passwordHash,
    });
  } catch (error) {
    // Lost a race with a concurrent signup for the same email.
    if (isDuplicateKeyError(error)) throw emailExists();
    throw error;
  }

  let session: NewSession;
  try {
    session = await startSession(user, now);
  } catch (error) {
    // Without a session the new account would be stuck: "email already exists"
    // on every retry. Remove it so signing up again works (review finding #4).
    await deleteUserById(user._id).catch(() => undefined);
    throw error;
  }
  return { user: toPublicUser(user), hasWedding: false, session };
}

export async function login(input: LoginInput, context: RequestContext): Promise<AuthResult> {
  const now = context.now ?? new Date();
  const emailNormalized = normalizeEmail(input.email);
  await enforceRateLimits(
    [
      [AUTH_RATE_LIMITS.loginPerIp, context.ip],
      [AUTH_RATE_LIMITS.loginPerEmail, emailNormalized],
    ],
    now,
  );

  const user = await findUserByEmail(emailNormalized);
  const valid = user
    ? await verifyPassword(user.passwordHash, input.password)
    : await verifyAgainstDummy(input.password);
  // One message whether the email is unknown or the password is wrong (API_DESIGN §12).
  if (!user || !valid) {
    throw new AppError("UNAUTHENTICATED", INVALID_CREDENTIALS_MESSAGE);
  }

  const session = await startSession(user, now);
  // Signing in again ends the session from the old cookie (review finding #8).
  await logout(context.previousSessionToken);
  const publicUser = toPublicUser(user);
  return { user: publicUser, hasWedding: await hasWedding(publicUser), session };
}

/** Deletes the session for this raw token. Returns false if there was none. */
export async function logout(token: string | undefined): Promise<boolean> {
  if (!token || !TOKEN_SHAPE.test(token)) return false;
  return deleteSession(hashToken(token));
}

/** The signed-in user for a raw session token, or null if missing, expired or revoked. */
export async function getSessionUser(
  token: string | undefined,
  now = new Date(),
): Promise<PublicUser | null> {
  if (!token || !TOKEN_SHAPE.test(token)) return null;
  const found = await findActiveSessionUser(hashToken(token), now);
  if (!found) return null;
  const user = toPublicUser(found.user);
  leaveCurrentWedding(user, found.current);
  return user;
}

export async function getMe(user: PublicUser): Promise<MeResponse> {
  const current = await getCurrentWedding(user);
  if (!current) return { user, membership: null, wedding: null };
  const { wedding, role } = current;
  return {
    user,
    membership: { role },
    wedding: {
      id: wedding._id.toString(),
      brideName: wedding.brideName,
      groomName: wedding.groomName,
      weddingDate: wedding.weddingDate,
    },
  };
}

function emailExists() {
  return new AppError("EMAIL_ALREADY_EXISTS", EMAIL_EXISTS_MESSAGE, {
    status: 409,
    details: { email: EMAIL_EXISTS_MESSAGE },
  });
}
