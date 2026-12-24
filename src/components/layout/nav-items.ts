/**
 * Dashboard navigation from PRD §10. Each item is "Coming soon" until its
 * roadmap step ships (docs/PROJECT_STATUS.md). The step adds `href` and
 * removes `comingSoon`.
 */
export type NavItem = {
  label: string;
  href?: string;
  comingSoon?: boolean;
  /** Roadmap step that delivers it. */
  step: number;
  children?: NavItem[];
};

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Dashboard", comingSoon: true, step: 3 },
  { label: "Events", comingSoon: true, step: 5 },
  { label: "Tasks", comingSoon: true, step: 5 },
  {
    label: "Guests",
    comingSoon: true,
    step: 6,
    children: [
      { label: "Guest List", comingSoon: true, step: 6 },
      { label: "Invitations", comingSoon: true, step: 6 },
      { label: "RSVP", comingSoon: true, step: 6 },
    ],
  },
  { label: "Expenses", comingSoon: true, step: 8 },
  {
    label: "Vendors",
    comingSoon: true,
    step: 8,
    children: [
      { label: "My Vendors", comingSoon: true, step: 8 },
      { label: "Discover Vendors", comingSoon: true, step: 8 },
    ],
  },
  { label: "Wedding Website", comingSoon: true, step: 9 },
  {
    label: "Photos",
    comingSoon: true,
    step: 10,
    children: [
      { label: "Gallery", comingSoon: true, step: 10 },
      { label: "Guest Upload", comingSoon: true, step: 10 },
      { label: "QR Code", comingSoon: true, step: 10 },
    ],
  },
  { label: "Live Stream", comingSoon: true, step: 9 },
  {
    label: "Settings",
    comingSoon: true,
    step: 3,
    children: [
      { label: "Wedding Details", comingSoon: true, step: 3 },
      { label: "Wedding Members", comingSoon: true, step: 4 },
    ],
  },
];
