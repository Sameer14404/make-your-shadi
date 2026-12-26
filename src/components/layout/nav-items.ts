import {
  EVENTS_HREF,
  MEMBERS_HREF,
  TASKS_HREF,
  GUESTS_HREF,
  EXPENSES_HREF,
  VENDORS_HREF,
  WEBSITE_HREF,
  LIVESTREAM_HREF,
  PHOTOS_HREF,
  WEDDING_DETAILS_HREF,
} from "@/components/auth/auth-routes";
import type { IconName } from "@/components/icons";

/**
 * Signed-in navigation: the PRD §10 sections in the Stitch "Home" grouping
 * (DECISIONS #30). An item without `href` isn't built yet and shows "Soon";
 * its roadmap step adds the `href`.
 */
export type NavItem = {
  label: string;
  icon: IconName;
  href?: string;
  /** Roadmap step that delivers it. */
  step: number;
  /** A shortcut into another item's page: never shown as the current page. */
  shortcut?: boolean;
};

export type NavGroup = { label?: string; items: readonly NavItem[] };

export const DASHBOARD_HREF = "/dashboard";

export const NAV_GROUPS: readonly NavGroup[] = [
  { items: [{ label: "Dashboard", icon: "home", href: DASHBOARD_HREF, step: 3 }] },
  {
    label: "Plan",
    items: [
      { label: "Events", icon: "calendar", href: EVENTS_HREF, step: 5 },
      { label: "Tasks", icon: "check", href: TASKS_HREF, step: 5 },
    ],
  },
  {
    label: "People",
    items: [{ label: "Guests & RSVP", icon: "users", step: 6, href: GUESTS_HREF }],
  },
  {
    label: "Money",
    items: [
      { label: "Expenses", icon: "wallet", href: EXPENSES_HREF, step: 8 },
      { label: "Vendors", icon: "store", href: VENDORS_HREF, step: 8 },
    ],
  },
  {
    label: "Share",
    items: [
      // Emailing lives on the Guests page (DECISIONS #38).
      { label: "Invitations", icon: "mail", href: GUESTS_HREF, step: 7, shortcut: true },
      { label: "Website", icon: "globe", href: WEBSITE_HREF, step: 9 },
      { label: "Photos", icon: "image", href: PHOTOS_HREF, step: 10 },
      // The live stream is set up on the Website page (DECISIONS #42).
      { label: "Live stream", icon: "video", href: LIVESTREAM_HREF, step: 9, shortcut: true },
    ],
  },
  {
    label: "Settings",
    items: [
      { label: "Wedding details", icon: "editNote", href: WEDDING_DETAILS_HREF, step: 3 },
      { label: "Wedding members", icon: "family", href: MEMBERS_HREF, step: 4 },
    ],
  },
];

/** True when `pathname` is `href` or a page under it. */
export function isActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
