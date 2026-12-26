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
export const EVENTS_HREF = "/events";
export const TASKS_HREF = "/tasks";
export const GUESTS_HREF = "/guests";
export const EXPENSES_HREF = "/expenses";
export const VENDORS_HREF = "/vendors";
export const WEBSITE_HREF = "/website";
export const LIVESTREAM_HREF = "/website#live-stream";
export const PHOTOS_HREF = "/photos";

/** Settings → Wedding members (PRD 9.4). */
export const MEMBERS_HREF = "/settings/members";

/** A member invitation link (DECISIONS #27). */
export function joinHref(token: string): string {
  return `/join/${token}`;
}

const NEXT_ALLOWED = /^\/join\/[A-Za-z0-9_-]{1,100}$/;

/**
 * The `?next=` destination after signing in or up, if it's one we allow.
 * Only invitation links qualify, so the parameter can't send people elsewhere.
 */
export function safeNextHref(value: string | null | undefined): string | null {
  return value && NEXT_ALLOWED.test(value) ? value : null;
}

/**
 * Goes to the invitation after signing in or up with a full page load: the
 * browser may hold a signed-out copy of that page, and the cookie just changed.
 */
export function goToNext(next: string): void {
  window.location.assign(next);
}

/** `/login` or `/signup` that returns to `next` afterwards. */
export function withNext(path: "/login" | "/signup", next: string | null): string {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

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
