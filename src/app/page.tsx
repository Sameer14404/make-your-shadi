import type { Metadata } from "next";

import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: { absolute: "Make My Marriage: your whole wedding, beautifully organised" },
  description:
    "Plan your Indian wedding with your family: events, guests and RSVPs, budget, vendors, invitations and photos in one shared space.",
};

export default function HomePage() {
  return <LandingPage showDevLinks={process.env.NODE_ENV !== "production"} />;
}
