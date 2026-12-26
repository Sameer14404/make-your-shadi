import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";

import { IconFont } from "@/components/icons";
import { GalleryBusy, GalleryUnavailable, GuestGallery } from "@/components/photos/guest-gallery";
import { Spinner } from "@/components/ui/spinner";
import { isObjectId } from "@/lib/object-id";
import { ALL_ALBUM, OTHER_ALBUM, PHOTO_PAGE_DEFAULT } from "@/modules/photos/schemas";
import { getPublicGallery, listPublicPhotos } from "@/modules/photos/service";
import { AppError } from "@/server/http/app-error";

export const metadata: Metadata = {
  title: "Wedding photos",
  robots: { index: false, follow: false },
  // The gallery token is in the URL: never send it to other sites as a referrer.
  referrer: "no-referrer",
};

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** The guest gallery from a link or QR code (PRD 9.20–9.23). No sign-in. */
export default function GalleryPage(props: Props) {
  return (
    <div data-theme="light">
      <IconFont />
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-background">
            <Spinner label="Opening the wedding gallery" />
          </div>
        }
      >
        <Gallery {...props} />
      </Suspense>
    </div>
  );
}

async function Gallery({ params, searchParams }: Props) {
  const { token } = await params;
  const { event } = await searchParams;
  await connection();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

  // Both calls count against the view limit and re-check the link, so either
  // one may find the gallery closed or busy.
  const loaded = await (async () => {
    const gallery = await getPublicGallery(token, ip);
    // An event QR code opens its album; a removed event falls back to "Other memories".
    const wanted = typeof event === "string" && isObjectId(event) ? event : null;
    const found = wanted ? gallery.albums.events.some((item) => item.id === wanted) : false;
    const album = found ? wanted! : wanted ? OTHER_ALBUM : ALL_ALBUM;
    const page = await listPublicPhotos(token, { album, limit: PHOTO_PAGE_DEFAULT }, ip);
    return { gallery, album, page, eventMissing: Boolean(wanted && !found) };
  })().catch((error: unknown) => {
    if (error instanceof AppError && error.code === "NOT_FOUND") return "unavailable" as const;
    if (error instanceof AppError && error.code === "RATE_LIMITED") return "busy" as const;
    throw error;
  });
  if (loaded === "unavailable") return <GalleryUnavailable />;
  if (loaded === "busy") return <GalleryBusy />;
  const { gallery, album, page, eventMissing } = loaded;

  return (
    <GuestGallery
      token={token}
      gallery={gallery}
      initialAlbum={album}
      initialPage={page}
      eventMissing={eventMissing}
    />
  );
}
