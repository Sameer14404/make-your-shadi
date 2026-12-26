import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { longDate } from "@/components/guests/guest-format";
import { IconFont } from "@/components/icons";
import { eventWhen } from "@/components/invite/invite-format";
import { PrintCard } from "@/components/photos/print-card";
import { eventGalleryUrl } from "@/components/photos/share-gallery";
import { getAlbums, getGallerySettings } from "@/modules/photos/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Print QR card",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** A printable QR card for the wedding or one event (PRD 9.23, DECISIONS #36). */
export default function PrintPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={null}>
      <IconFont />
      <Print searchParams={searchParams} />
    </Suspense>
  );
}

async function Print({ searchParams }: { searchParams: SearchParams }) {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);
  const { event: eventParam } = await searchParams;

  const [settings, albums] = await Promise.all([getGallerySettings(user), getAlbums(user)]);
  const { wedding } = current;
  const couple = `${wedding.groomName} & ${wedding.brideName}`;
  const eyebrow = `${couple} · ${longDate(wedding.weddingDate)}`;
  const event = albums.events.find((item) => item.id === eventParam);

  return event ? (
    <PrintCard
      url={eventGalleryUrl(settings.galleryUrl, event.id)}
      eyebrow={eyebrow}
      title={`${event.name} Memories 📸`}
      details={eventWhen(event.startsAt, wedding.timeZone)}
      body={`Scan to share your ${event.name} photos with ${couple}.`}
    />
  ) : (
    <PrintCard
      url={settings.galleryUrl}
      eyebrow={eyebrow}
      title="Share the Memories 📸"
      details={wedding.location?.city ?? null}
      body={`Scan to upload and view photos from ${couple}'s wedding.`}
    />
  );
}
