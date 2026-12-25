import type { IconName } from "@/components/icons";

/*
 * Copy for the landing page, taken from the Stitch design in
 * docs/design/landing/MakeMyMarriageDesktop.html. Only the lines that promise
 * something the PRD does not include (Google sign-in, a demo wedding, real-time
 * updates, an unlisted website) were changed. See docs/DECISIONS.md #14.
 */

/** Account pages, built in step 2 (Accounts). Until then these links 404. */
export const SIGN_UP_HREF = "/signup";
export const LOG_IN_HREF = "/login";

export const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#faq", label: "FAQ" },
] as const;

export type Tone = "primary" | "blush";
type IconCard = { icon: IconName; title: string; body: string; tone?: Tone };

export const CEREMONIES: { icon: IconName; label: string; tone: Tone }[] = [
  { icon: "leaf", label: "Haldi", tone: "primary" },
  { icon: "flower", label: "Mehndi", tone: "blush" },
  { icon: "music", label: "Sangeet", tone: "primary" },
  { icon: "heart", label: "Wedding", tone: "blush" },
  { icon: "party", label: "Reception", tone: "primary" },
];

export const PROBLEMS: IconCard[] = [
  {
    icon: "chat",
    title: "Shared family workspace",
    body: "Guest counts and tasks in one place—no forwarded screenshots.",
  },
  {
    icon: "calculator",
    title: "Live Rupee budget",
    body: "Track advances and dues in ₹12,50,000.",
    tone: "blush",
  },
  {
    icon: "scan",
    title: "Zero-login guest access",
    body: "One link or QR code for RSVPs and photo uploads.",
  },
];

export const FEATURES: IconCard[] = [
  { icon: "calendar", title: "Events", body: "Ceremony timings & venues" },
  { icon: "users", title: "Guests & RSVP", body: "Households & headcounts" },
  { icon: "wallet", title: "Budget & expenses", body: "Planned vs. paid in ₹" },
  { icon: "check", title: "Tasks & shopping", body: "Trousseau & gifting lists" },
  { icon: "store", title: "Vendor discovery", body: "Search & shortlists", tone: "blush" },
  { icon: "mail", title: "Digital invitations", body: "E-invites with RSVP links", tone: "blush" },
  { icon: "globe", title: "Wedding website", body: "Maps & guest itinerary", tone: "blush" },
  {
    icon: "image",
    title: "Photos & live stream",
    body: "QR albums & YouTube stream",
    tone: "blush",
  },
];

export const AUDIENCES: IconCard[] = [
  {
    icon: "family",
    title: "Family members",
    body: "Join with your own account to share tasks, budgets, and vendor shortlists.",
  },
  {
    icon: "qr",
    title: "Guests need no login",
    body: "RSVP and upload wedding photos directly via invitation link or gallery QR code.",
    tone: "blush",
  },
];

export const STEPS: IconCard[] = [
  { icon: "login", title: "Create your account", body: "Sign up with your email." },
  { icon: "calendarPlus", title: "Create your wedding", body: "Add events, budget, and guests." },
  { icon: "send", title: "Invite family and share", body: "Collaborate and send e-invites." },
];

export const FAQS: { question: string; answer: string }[] = [
  {
    question: "Is Make My Marriage really free to start?",
    answer:
      "Yes. You can plan your ceremonies, manage guests and budgets, and invite family members for free.",
  },
  {
    question: "Do guests need an account to RSVP or upload photos?",
    answer:
      "No. Guests simply tap their personal invitation link or scan your gallery QR code—no sign-in or app download required.",
  },
  {
    question: "Can both families collaborate on the same wedding?",
    answer:
      "Yes. Invite parents, siblings, and coordinators with their own accounts so everyone works from the same plan.",
  },
  {
    question: "Does the budget tracker support Indian Rupee formatting?",
    answer:
      "Every budget, advance, and vendor milestone is formatted in Indian numbering (₹12,50,000) out of the box.",
  },
  {
    question: "How private are our wedding website and photos?",
    answer:
      "Your photo galleries are private: only people with your gallery link or QR code can open them, and they aren't indexed by search engines. Your wedding website shows only the details you choose to publish.",
  },
];
