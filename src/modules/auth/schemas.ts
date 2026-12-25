import { z } from "zod";

/**
 * Validation for the auth APIs (API_DESIGN §11–§14). Shared by the Route
 * Handlers and the sign-in and sign-up forms, so the browser shows the same
 * messages the server would return. No server-only imports here.
 */

export const NAME_MAX = 100;
export const EMAIL_MAX = 254;
/** DECISIONS #18: 8–128 characters, no composition rules (NIST SP 800-63B). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const nameSchema = z
  .string({ error: "Enter your name" })
  .trim()
  .min(1, "Enter your name")
  .max(NAME_MAX, `Use ${NAME_MAX} characters or fewer`);

export const emailSchema = z
  .string({ error: "Enter your email address" })
  .trim()
  .min(1, "Enter your email address")
  .max(EMAIL_MAX, "Enter a valid email address")
  .pipe(z.email("Enter a valid email address"));

export const newPasswordSchema = z
  .string({ error: "Enter a password" })
  .min(1, "Enter a password")
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `Use ${PASSWORD_MAX} characters or fewer`);

/** Login only checks presence and the upper bound; the rules belong to signup. */
export const currentPasswordSchema = z
  .string({ error: "Enter your password" })
  .min(1, "Enter your password")
  .max(PASSWORD_MAX, "Invalid email or password");

export const signupSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: currentPasswordSchema,
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

/** DATABASE_DESIGN §7: trim and lowercase only, no provider-specific rewriting. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Public user shape returned by the auth APIs. Never includes the password hash. */
export type PublicUser = { id: string; name: string; email: string };

export type AuthResponse = { user: PublicUser; hasWedding: boolean };

export type MeResponse = {
  user: PublicUser;
  membership: { role: "ADMIN" | "MANAGER" } | null;
  wedding: { id: string; brideName: string; groomName: string; weddingDate: string } | null;
};
