import "server-only";

import argon2 from "argon2";

/**
 * Password hashing with argon2id (DECISIONS #5), using the library's maintained
 * defaults rather than hand-tuned parameters. Length limits live in the Zod
 * schemas (8–128 characters, DECISIONS #18), so a huge password never reaches
 * the hasher.
 */

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    // A malformed stored hash is treated as a failed match, never as a crash.
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Runs a verification of the same cost when no account matches, so login takes
 * as long for an unknown email as for a wrong password. Without this, response
 * time would reveal which emails have accounts (API_DESIGN §12).
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword("dummy-password-for-timing-only");
  await verifyPassword(await dummyHash, password);
  return false;
}
