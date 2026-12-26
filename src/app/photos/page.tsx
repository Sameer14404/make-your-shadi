import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { PhotosSkeleton, PhotosView } from "@/components/photos/photos-view";
import { PHOTO_PAGE_DEFAULT } from "@/modules/photos/schemas";
import { getAlbums, listPhotos } from "@/modules/photos/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Photos",
  robots: { index: false, follow: false },
};

/** Photos (PRD 9.20–9.21): the first page and the albums are rendered on the server. */
export default function PhotosPage() {
  return (
    <Suspense
      fallback={
        <div data-theme="light" className="min-h-dvh bg-background">
          <IconFont />
          <PhotosSkeleton />
        </div>
      }
    >
      <Photos />
    </Suspense>
  );
}

async function Photos() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  const [page, albums] = await Promise.all([
    listPhotos(user, { album: "all", uploader: "everyone", limit: PHOTO_PAGE_DEFAULT }),
    getAlbums(user),
  ]);
  return (
    <WeddingShell user={user} current={current}>
      <PhotosView initialPage={page} initialAlbums={albums} timeZone={current.wedding.timeZone} />
    </WeddingShell>
  );
}
