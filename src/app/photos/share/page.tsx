import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { ShareGallery } from "@/components/photos/share-gallery";
import { Spinner } from "@/components/ui/spinner";
import { getAlbums, getGallerySettings } from "@/modules/photos/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Share gallery & QR codes",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Share gallery & QR codes (PRD 9.23, DECISIONS #36). */
export default function SharePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div
          data-theme="light"
          className="flex min-h-dvh items-center justify-center bg-background"
        >
          <IconFont />
          <Spinner label="Loading your QR codes" />
        </div>
      }
    >
      <Share searchParams={searchParams} />
    </Suspense>
  );
}

async function Share({ searchParams }: { searchParams: SearchParams }) {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);
  const { tab } = await searchParams;

  const [settings, albums] = await Promise.all([getGallerySettings(user), getAlbums(user)]);
  const { wedding } = current;
  return (
    <WeddingShell user={user} current={current}>
      <ShareGallery
        initialSettings={settings}
        events={albums.events}
        timeZone={wedding.timeZone}
        initialTab={tab === "events" ? "events" : "wedding"}
        wedding={{
          groomName: wedding.groomName,
          brideName: wedding.brideName,
          weddingDate: wedding.weddingDate,
          city: wedding.location?.city ?? null,
        }}
      />
    </WeddingShell>
  );
}
