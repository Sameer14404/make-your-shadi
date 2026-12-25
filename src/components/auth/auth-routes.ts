/**
 * Auth page addresses and the messages passed to /login. Plain constants with
 * no "use client", so Server Components (pages, redirects) can import them.
 */

/** Home for signed-in users with a wedding (the dashboard placeholder until step 3b). */
export const AFTER_AUTH_HREF = "/dashboard";

/** Wedding creation, for signed-in users without a wedding (PRD 9.2). */
export const ONBOARDING_HREF = "/onboarding";

/** Settings → Wedding details (PRD 9.25). */
export const WEDDING_DETAILS_HREF = "/settings/wedding";

/** Where to go after signing in or up. */
export function homeHref(hasWedding: boolean): string {
  return hasWedding ? AFTER_AUTH_HREF : ONBOARDING_HREF;
}

/**
 * Messages passed to /login in the URL (`?reason=`). Only these fixed keys are
 * accepted, so the URL can never inject text into the page.
 */
export const LOGIN_NOTICES = {
  expired: {
    tone: "info",
    text: "You were signed out for your security. Sign in again to continue.",
  },
  "signed-out": { tone: "success", text: "You've signed out." },
} as const;

export type LoginNoticeKey = keyof typeof LOGIN_NOTICES;

export function loginHref(reason?: LoginNoticeKey): string {
  return reason ? `/login?reason=${reason}` : "/login";
}

export function parseLoginNotice(search: string): LoginNoticeKey | null {
  const reason = new URLSearchParams(search).get("reason");
  return reason !== null && Object.hasOwn(LOGIN_NOTICES, reason)
    ? (reason as LoginNoticeKey)
    : null;
}
