"use client";

/* Signed Cloudinary URLs are already resized; see photo-parts.tsx. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icons";
import { dateRange, eventWhen } from "@/components/invite/invite-format";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { cn } from "@/lib/cn";
import {
  ALL_ALBUM,
  MAX_PHOTOS_PER_BATCH,
  OTHER_ALBUM,
  OTHER_ALBUM_LABEL,
  PHOTO_PAGE_DEFAULT,
  UPLOADER_NAME_MAX,
  type PhotoView,
  type PublicGallery,
} from "@/modules/photos/schemas";

import { fetchPhotos, newUploadItems, runUploads, type UploadItem } from "./photo-client";
import {
  AlbumPills,
  GridSkeleton,
  PhotoGrid,
  PhotoViewer,
  UploadRows,
  albumOptions,
  uploadCounts,
  autoPrimary,
  autoSecondary,
} from "./photo-parts";
import { ACCEPT_PHOTOS } from "./upload-panel";

export const FALLBACK_HERO = "/invite/welcome.jpg";

type Page = { data: PhotoView[]; nextCursor: string | null };

function galleryQuery(token: string, album: string, cursor?: string | null) {
  const params = new URLSearchParams({ limit: String(PHOTO_PAGE_DEFAULT) });
  if (album !== ALL_ALBUM) params.set("album", album);
  if (cursor) params.set("cursor", cursor);
  return `/api/public/galleries/${token}/photos?${params.toString()}`;
}

/**
 * The guest gallery (Stitch "Guest Gallery — …"), opened from the gallery
 * link or a QR code; an event's QR code opens its album and uploads go there.
 */
export function GuestGallery({
  token,
  gallery,
  initialAlbum,
  initialPage,
  eventMissing,
}: {
  token: string;
  gallery: PublicGallery;
  initialAlbum: string;
  initialPage: Page;
  /** The QR code's event was removed: its photos now go to "Other memories". */
  eventMissing: boolean;
}) {
  const { wedding } = gallery;
  const [albums, setAlbums] = useState(gallery.albums);
  const [album, setAlbum] = useState(initialAlbum);
  const [page, setPage] = useState<Page>(initialPage);
  const [status, setStatus] = useState<"ready" | "loading" | "error">("ready");
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const request = useRef(0);

  const couple = `${wedding.groomName} & ${wedding.brideName}`;
  const event = albums.events.find((item) => item.id === album);
  const title = event
    ? `${event.name} Memories`
    : album === OTHER_ALBUM
      ? OTHER_ALBUM_LABEL
      : couple;
  const when = event
    ? eventWhen(event.startsAt, wedding.timeZone).split(" · ")[0]
    : dateRange(wedding.weddingDate, albums.events, wedding.timeZone);
  const place = [when, wedding.city].filter(Boolean).join(" · ");
  const hero = page.data[0]?.viewUrl ?? FALLBACK_HERO;
  const photoCount = event?.count ?? (album === OTHER_ALBUM ? albums.other : albums.total);
  const addLabel = event ? `Add photos to ${event.name}` : "Add your photos";

  async function load(next: string) {
    const id = ++request.current;
    setStatus("loading");
    try {
      const [photos, info] = await Promise.all([
        fetchPhotos(galleryQuery(token, next)),
        fetch(`/api/public/galleries/${token}`, { cache: "no-store" }).then(async (response) => {
          if (!response.ok) throw new Error("gallery");
          return ((await response.json()) as { data: PublicGallery }).data;
        }),
      ]);
      if (id !== request.current) return;
      setPage({ data: photos.data, nextCursor: photos.pagination.nextCursor });
      setAlbums(info.albums);
      setStatus("ready");
    } catch {
      if (id === request.current) setStatus("error");
    }
  }

  function choose(next: string) {
    setAlbum(next);
    const url = new URL(window.location.href);
    if (next === ALL_ALBUM || next === OTHER_ALBUM) url.searchParams.delete("event");
    else url.searchParams.set("event", next);
    window.history.replaceState(null, "", url);
    void load(next);
  }

  async function loadMore() {
    if (!page.nextCursor) return;
    // A newer load (another album) makes this page stale.
    const id = request.current;
    setLoadingMore(true);
    try {
      const more = await fetchPhotos(galleryQuery(token, album, page.nextCursor));
      if (id !== request.current) return;
      setPage((current) => ({
        data: [
          ...current.data,
          ...more.data.filter((photo) => !current.data.some((p) => p.id === photo.id)),
        ],
        nextCursor: more.pagination.nextCursor,
      }));
    } catch {
      // Keep what's shown; the button stays for another try.
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div data-theme="light" className="min-h-dvh bg-background text-fg">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1040px] items-center justify-between gap-3 px-4 py-3">
          <span className="font-heading text-lg font-semibold text-primary">Make My Marriage</span>
          <span className="truncate text-sm text-fg-secondary">{couple} · Guest Gallery</span>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1040px] flex-col gap-6 px-4 pb-12 pt-4 lg:pt-8">
        <section className="relative overflow-hidden rounded-2xl bg-cocoa">
          <img src={hero} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E1519]/90 via-[#1E1519]/45 to-[#1E1519]/10" />
          <div className="relative flex min-h-[240px] flex-col justify-end gap-4 p-5 lg:min-h-[260px] lg:flex-row lg:items-end lg:justify-between lg:p-8">
            <div className="flex flex-col gap-1">
              {event && <p className="text-sm font-medium text-white/85">{couple}</p>}
              <p className="text-sm text-white/85">{place}</p>
              <h1 className="font-heading text-4xl font-semibold text-white drop-shadow-sm lg:text-5xl">
                {title}
              </h1>
            </div>
            {gallery.guestUploadsEnabled && (
              <div className="flex flex-col items-stretch gap-1 lg:items-end">
                <button
                  type="button"
                  onClick={() => setSheetOpen(true)}
                  className={cn(primaryClass, "min-h-12 px-5 text-base lg:w-auto")}
                >
                  <Icon name="addPhoto" size={20} />
                  {addLabel}
                </button>
                <p className="text-center text-xs text-white/80">No sign-in needed</p>
              </div>
            )}
          </div>
        </section>

        {eventMissing && (
          <p role="status" className="rounded-lg bg-pending-bg px-4 py-3 text-sm text-pending-fg">
            This celebration&apos;s album is no longer available — your photos will go to{" "}
            {OTHER_ALBUM_LABEL}.
          </p>
        )}
        {!gallery.guestUploadsEnabled && (
          <section className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4">
            <Icon name="pause" size={24} className="text-primary" />
            <div>
              <h2 className="font-semibold">Uploads are paused</h2>
              <p className="text-sm text-fg-secondary">
                {couple} have paused new photo uploads for now. You can still browse and download
                all the wedding memories.
              </p>
            </div>
          </section>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm text-fg-secondary">Viewing album (tap to switch)</p>
            <p className="text-sm text-fg-secondary">
              {photoCount} {photoCount === 1 ? "photo" : "photos"}
            </p>
          </div>
          <AlbumPills
            label="Albums"
            options={albumOptions(albums, "All")}
            value={album}
            onChange={choose}
            showCounts={false}
          />
        </div>

        {status === "loading" ? (
          <GridSkeleton count={6} />
        ) : status === "error" ? (
          <section
            role="alert"
            className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-10 text-center"
          >
            <Icon name="cloudOff" size={28} className="text-primary" />
            <p>We couldn&apos;t load the photos. Please check your connection.</p>
            <button
              type="button"
              onClick={() => void load(album)}
              className={cn(autoSecondary, "px-5")}
            >
              Try again
            </button>
          </section>
        ) : page.data.length === 0 ? (
          <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
              <Icon name="camera" size={28} />
            </span>
            <h2 className="font-heading text-2xl font-semibold">No photos here yet</h2>
            <p className="max-w-sm text-pretty text-fg-secondary">
              Be the first to share a moment{event ? ` from the ${event.name} celebration` : ""}{" "}
              with {couple}.
            </p>
            {gallery.guestUploadsEnabled && (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className={cn(autoPrimary, "px-5")}
              >
                <Icon name="addPhoto" size={18} />
                Add your photos
              </button>
            )}
          </section>
        ) : (
          <>
            <PhotoGrid
              photos={page.data}
              timeZone={wedding.timeZone}
              onOpen={setViewer}
              captions={false}
            />
            {page.nextCursor && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className={cn(autoSecondary, "px-6 disabled:opacity-60")}
                >
                  {loadingMore ? "Loading…" : "Load more photos"}
                </button>
              </div>
            )}
          </>
        )}
      </main>
      <footer className="pb-8 text-center text-sm text-fg-secondary">
        Made with love on Make My Marriage
      </footer>

      {viewer !== null && (
        <PhotoViewer
          photos={page.data}
          index={viewer}
          timeZone={wedding.timeZone}
          onIndex={setViewer}
          onClose={() => setViewer(null)}
        />
      )}
      {sheetOpen && (
        <GuestUploadSheet
          token={token}
          couple={couple}
          events={albums.events}
          initialEventId={event?.id ?? null}
          onClose={() => setSheetOpen(false)}
          onView={(target) => {
            setSheetOpen(false);
            choose(target);
          }}
          onUploaded={() => void load(album)}
        />
      )}
    </div>
  );
}

/** Step 1 celebration, step 2 name, step 3 photos; then thank-you (Stitch "Upload Photos"). */
function GuestUploadSheet({
  token,
  couple,
  events,
  initialEventId,
  onClose,
  onView,
  onUploaded,
}: {
  token: string;
  couple: string;
  events: PublicGallery["albums"]["events"];
  initialEventId: string | null;
  onClose: () => void;
  onView: (album: string) => void;
  onUploaded: () => void;
}) {
  const [eventId, setEventId] = useState<string>(initialEventId ?? "");
  const [name, setName] = useState("");
  const [items, setItems] = useState<UploadItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { done, failed, busy, total } = uploadCounts(items);
  const album = events.find((event) => event.id === eventId);
  const albumLabel = album ? `${album.name} Memories` : OTHER_ALBUM_LABEL;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  const endpoints = {
    uploadUrl: `/api/public/galleries/${token}/upload-url`,
    confirmUrl: `/api/public/galleries/${token}/photos`,
  };

  async function start(list: UploadItem[]) {
    setFinished(false);
    let saved = 0;
    await runUploads(
      list,
      endpoints,
      { eventId: eventId || null, uploaderName: name.trim() || null },
      (id, change) => {
        if (change.photo) saved += 1;
        setItems((current) =>
          current.map((item) => (item.id === id ? { ...item, ...change } : item)),
        );
      },
    );
    setFinished(true);
    if (saved) onUploaded();
  }

  function choose(files: File[]) {
    if (files.length === 0) return;
    setNotice(
      files.length > MAX_PHOTOS_PER_BATCH
        ? `You can add up to ${MAX_PHOTOS_PER_BATCH} photos at a time. The first ${MAX_PHOTOS_PER_BATCH} were added.`
        : null,
    );
    const added = newUploadItems(files.slice(0, MAX_PHOTOS_PER_BATCH));
    setItems(added);
    void start(added);
  }

  function retry() {
    const again = items.map((item) =>
      item.status === "failed" &&
      !item.error?.startsWith("Please choose") &&
      !item.error?.startsWith("Each photo")
        ? { ...item, status: "waiting" as const, progress: 0, error: undefined }
        : item,
    );
    setItems(again);
    void start(again);
  }

  function reset() {
    setItems([]);
    setFinished(false);
    setNotice(null);
  }

  const firstName = name.trim().split(/\s+/)[0];
  const pill = (active: boolean) =>
    cn(
      "min-h-11 rounded-full border px-4 text-sm font-medium",
      active ? "border-primary bg-primary text-on-primary" : "border-border bg-surface",
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-fg/40 sm:items-center sm:p-4"
      onKeyDown={(event) => event.key === "Escape" && !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-photos-title"
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface sm:max-w-lg sm:rounded-2xl"
      >
        {finished && done > 0 && failed === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
              <Icon name="heart" size={28} />
            </span>
            <h2
              id="share-photos-title"
              ref={headingRef}
              tabIndex={-1}
              className="font-heading text-3xl font-semibold outline-none"
            >
              Thank you{firstName ? `, ${firstName}` : ""}!
            </h2>
            <p className="text-pretty text-fg-secondary">
              Your {done} photo{done === 1 ? " has" : "s have"} been added to {albumLabel} for{" "}
              {couple} 💛
            </p>
            <div className="mt-2 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={() => onView(eventId || OTHER_ALBUM)}
                className={primaryClass}
              >
                View {albumLabel}
              </button>
              <button type="button" onClick={reset} className={secondaryClass}>
                Upload more photos
              </button>
            </div>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-2 border-b border-border px-4 py-3">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="Close"
                className="flex size-10 items-center justify-center rounded-full hover:bg-subtle disabled:opacity-40"
              >
                <Icon name="arrowLeft" />
              </button>
              <h2
                id="share-photos-title"
                ref={headingRef}
                tabIndex={-1}
                className="font-heading text-xl font-semibold outline-none"
              >
                Share your photos
              </h2>
            </header>
            <div className="flex flex-col gap-6 overflow-y-auto px-5 py-5">
              <fieldset disabled={items.length > 0} className="flex flex-col gap-2">
                <legend className="mb-2">
                  <span className="block text-xs uppercase tracking-wide text-fg-secondary">
                    Step 1 of 3
                  </span>
                  <span className="font-semibold">Which celebration?</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {events.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      aria-pressed={eventId === event.id}
                      onClick={() => setEventId(event.id)}
                      className={pill(eventId === event.id)}
                    >
                      {event.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={eventId === ""}
                    onClick={() => setEventId("")}
                    className={pill(eventId === "")}
                  >
                    {events.length ? "Other / not sure" : OTHER_ALBUM_LABEL}
                  </button>
                </div>
              </fieldset>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs uppercase tracking-wide text-fg-secondary">
                  Step 2 of 3
                </span>
                <label htmlFor="guest-name" className="font-semibold">
                  Your name (optional)
                </label>
                <input
                  id="guest-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={UPLOADER_NAME_MAX}
                  disabled={items.length > 0}
                  autoComplete="name"
                  placeholder="e.g. Rohan Malhotra"
                  aria-describedby="guest-name-hint"
                  className="min-h-12 rounded-lg border border-fg-muted bg-surface px-3 text-base disabled:opacity-60"
                />
                <p id="guest-name-hint" className="text-sm text-fg-secondary">
                  So the couple knows who shared them
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-fg-secondary">
                  Step 3 of 3
                </span>
                {items.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      className={cn(primaryClass, "min-h-14 text-base")}
                    >
                      <Icon name="addPhoto" size={20} />
                      Choose photos
                    </button>
                    <p className="text-center text-xs text-fg-secondary">
                      JPG, PNG, WebP or HEIC · up to 10 MB each · up to {MAX_PHOTOS_PER_BATCH} at a
                      time
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-baseline justify-between">
                      <p role="status" className="font-semibold">
                        {busy
                          ? `Uploading ${done + 1 > total ? total : done + 1} of ${total}…`
                          : failed
                            ? `${done} added, ${failed} couldn't upload`
                            : `${done} added`}
                      </p>
                    </div>
                    {busy && (
                      <p className="text-sm text-fg-secondary">
                        Keep this page open until it finishes.
                      </p>
                    )}
                    <UploadRows items={items} onRetry={!busy ? retry : undefined} />
                    {finished && (
                      <button type="button" onClick={reset} className={secondaryClass}>
                        Add more
                      </button>
                    )}
                  </>
                )}
                {notice && (
                  <p role="status" className="text-sm text-fg-secondary">
                    {notice}
                  </p>
                )}
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  accept={ACCEPT_PHOTOS}
                  className="sr-only"
                  tabIndex={-1}
                  aria-label="Choose photos"
                  onChange={(event) => {
                    choose([...(event.target.files ?? [])]);
                    event.target.value = "";
                  }}
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** "This gallery link isn't valid" (Stitch "Guest Gallery — Invalid Link"). */
export function GalleryUnavailable() {
  return (
    <main data-theme="light" className="flex min-h-dvh flex-col bg-background text-fg">
      <header className="border-b border-border bg-surface px-4 py-3">
        <span className="font-heading text-lg font-semibold text-primary">Make My Marriage</span>
      </header>
      <div className="flex flex-1 items-center justify-center px-4">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-border bg-surface p-8 text-center">
          <Icon name="linkOff" size={32} className="text-primary" />
          <h1 className="font-heading text-2xl font-semibold">
            This gallery link isn&apos;t valid
          </h1>
          <p className="text-fg-secondary">
            It may have been turned off by the couple. Please ask them for a fresh link or QR code.
          </p>
        </div>
      </div>
    </main>
  );
}

export function GalleryBusy() {
  return (
    <main
      data-theme="light"
      className="flex min-h-dvh items-center justify-center bg-background px-4 text-center text-fg"
    >
      <p className="max-w-sm">
        Lots of people are looking right now. Please wait a minute and open the gallery again.
      </p>
    </main>
  );
}
