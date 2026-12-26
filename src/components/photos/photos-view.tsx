"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icons";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { cn } from "@/lib/cn";
import {
  ALL_ALBUM,
  OTHER_ALBUM,
  OTHER_ALBUM_LABEL,
  PHOTO_PAGE_DEFAULT,
  type AlbumSummary,
  type PhotoView,
  type UploaderFilter,
} from "@/modules/photos/schemas";

import { fetchPhotos } from "./photo-client";
import {
  AlbumPills,
  GridSkeleton,
  PhotoGrid,
  PhotoViewer,
  albumName,
  albumOptions,
  autoPrimary,
  autoSecondary,
  SelectBox,
} from "./photo-parts";
import { UploadPanel } from "./upload-panel";

export const SHARE_HREF = "/photos/share";

export function photosQuery(album: string, uploader: UploaderFilter, cursor?: string | null) {
  const params = new URLSearchParams({ limit: String(PHOTO_PAGE_DEFAULT) });
  if (album !== ALL_ALBUM) params.set("album", album);
  if (uploader !== "everyone") params.set("uploader", uploader);
  if (cursor) params.set("cursor", cursor);
  return `/api/photos?${params.toString()}`;
}

type Page = { data: PhotoView[]; nextCursor: string | null };
type Pending = { kind: "delete"; ids: string[] } | { kind: "move"; ids: string[] } | null;

/**
 * Photos (Stitch "Photos — …" screens): albums by event, newest first, with a
 * viewer, multi-select (download, move, delete) and the upload panel.
 */
export function PhotosView({
  initialPage,
  initialAlbums,
  timeZone,
}: {
  initialPage: Page;
  initialAlbums: AlbumSummary;
  timeZone: string;
}) {
  const [albums, setAlbums] = useState(initialAlbums);
  const [album, setAlbum] = useState<string>(ALL_ALBUM);
  const [uploader, setUploader] = useState<UploaderFilter>("everyone");
  const [page, setPage] = useState<Page>(initialPage);
  const [status, setStatus] = useState<"ready" | "loading" | "error">("ready");
  const [loadingMore, setLoadingMore] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [viewer, setViewer] = useState<number | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [moveTo, setMoveTo] = useState("");
  const [working, setWorking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const request = useRef(0);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function load(nextAlbum = album, nextUploader = uploader) {
    const id = ++request.current;
    setStatus("loading");
    try {
      const [photos, summary] = await Promise.all([
        fetchPhotos(photosQuery(nextAlbum, nextUploader)),
        fetch("/api/photos/albums", { cache: "no-store" }).then(async (response) => {
          if (!response.ok) throw new Error("albums");
          return ((await response.json()) as { data: AlbumSummary }).data;
        }),
      ]);
      if (id !== request.current) return;
      setPage({ data: photos.data, nextCursor: photos.pagination.nextCursor });
      setAlbums(summary);
      setStatus("ready");
    } catch {
      if (id === request.current) setStatus("error");
    }
  }

  function chooseAlbum(next: string) {
    setAlbum(next);
    setSelected(new Set());
    void load(next, uploader);
  }

  function chooseUploader(next: UploaderFilter) {
    setUploader(next);
    setSelected(new Set());
    void load(album, next);
  }

  async function loadMore() {
    if (!page.nextCursor) return;
    // A newer load (another album or filter) makes this page stale.
    const id = request.current;
    setLoadingMore(true);
    try {
      const more = await fetchPhotos(photosQuery(album, uploader, page.nextCursor));
      if (id !== request.current) return;
      setPage((current) => ({
        data: [
          ...current.data,
          ...more.data.filter((photo) => !current.data.some((p) => p.id === photo.id)),
        ],
        nextCursor: more.pagination.nextCursor,
      }));
    } catch {
      if (id === request.current) setToast("We couldn't load more photos. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
  }

  /** Downloads one at a time; the browser may ask once to allow several files. */
  async function downloadSelected() {
    const photos = page.data.filter((photo) => selected.has(photo.id));
    for (const photo of photos) {
      const link = document.createElement("a");
      link.href = photo.downloadUrl;
      link.download = "";
      document.body.append(link);
      link.click();
      link.remove();
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  async function runBulk(body: Record<string, unknown>): Promise<number | null> {
    setWorking(true);
    try {
      const response = await fetch("/api/photos/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await response.json().catch(() => null)) as {
        data?: { count: number };
        error?: { message?: string };
      } | null;
      if (!response.ok || !json?.data) {
        setToast(json?.error?.message ?? "Something went wrong. Please try again.");
        return null;
      }
      return json.data.count;
    } catch {
      setToast("You seem to be offline. Please try again.");
      return null;
    } finally {
      setWorking(false);
    }
  }

  async function confirmPending() {
    if (!pending) return;
    if (pending.kind === "delete") {
      const count = await runBulk({ action: "delete", photoIds: pending.ids });
      if (count !== null) {
        setToast(`${count} photo${count === 1 ? "" : "s"} deleted`);
        setViewer(null);
      }
    } else {
      const count = await runBulk({
        action: "move",
        photoIds: pending.ids,
        eventId: moveTo || null,
      });
      if (count !== null) {
        const target =
          albums.events.find((event) => event.id === moveTo)?.name ?? OTHER_ALBUM_LABEL;
        setToast(`${count} photo${count === 1 ? "" : "s"} moved to ${target}`);
      }
    }
    setPending(null);
    stopSelecting();
    await load();
  }

  const options = albumOptions(albums);
  const current = albumName(albums, album);
  const empty = status === "ready" && page.data.length === 0;
  const noPhotosAtAll = albums.total === 0;
  const count = selected.size;

  return (
    <div className="mx-auto flex w-full max-w-[1140px] flex-col gap-6 px-4 py-6 lg:px-8 lg:py-10">
      {selecting ? (
        <header className="flex flex-col gap-1">
          <h1 className="font-heading text-3xl font-semibold lg:text-4xl">Photos</h1>
          <p className="text-fg-secondary">
            Select photos to download, move to another album, or delete.
          </p>
        </header>
      ) : (
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-3xl font-semibold lg:text-4xl">Photos</h1>
            <p className="text-fg-secondary">
              Collect and share wedding memories from family and guests.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href={SHARE_HREF} className={cn(autoSecondary, "flex-1 px-4 lg:flex-none")}>
              <Icon name="qr" size={18} />
              Share &amp; QR codes
            </Link>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className={cn(autoPrimary, "flex-1 px-4 lg:flex-none")}
            >
              <Icon name="upload" size={18} />
              Upload photos
            </button>
          </div>
        </header>
      )}

      {noPhotosAtAll && status === "ready" ? (
        <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-14 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
            <Icon name="image" size={28} />
          </span>
          <h2 className="font-heading text-2xl font-semibold">No photos yet</h2>
          <p className="max-w-md text-pretty text-fg-secondary">
            Upload your favourite moments or share a QR code so family and guests can add theirs
            right from their phones.
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className={cn(autoPrimary, "px-5")}
            >
              <Icon name="upload" size={18} />
              Upload photos
            </button>
            <Link href={SHARE_HREF} className={cn(autoSecondary, "px-5")}>
              <Icon name="qr" size={18} />
              Get QR code
            </Link>
          </div>
        </section>
      ) : (
        <>
          {selecting ? (
            <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-primary-tint px-4 py-3">
              <p role="status" className="font-medium">
                {count} selected
              </p>
              <button
                type="button"
                onClick={() => setSelected(new Set(page.data.map((photo) => photo.id)))}
                className="min-h-10 text-sm text-primary underline underline-offset-4"
              >
                Select all{album === ALL_ALBUM ? "" : ` in ${current}`}
              </button>
              <div className="ml-auto flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!count}
                  onClick={() => void downloadSelected()}
                  className={cn(autoSecondary, "min-h-10 px-3 disabled:opacity-50")}
                >
                  <Icon name="download" size={18} />
                  Download
                </button>
                <button
                  type="button"
                  disabled={!count}
                  onClick={() => {
                    setMoveTo(albums.events[0]?.id ?? "");
                    setPending({ kind: "move", ids: [...selected] });
                  }}
                  className={cn(autoSecondary, "min-h-10 px-3 disabled:opacity-50")}
                >
                  <Icon name="moveAlbum" size={18} />
                  Move album
                </button>
                <button
                  type="button"
                  disabled={!count}
                  onClick={() => setPending({ kind: "delete", ids: [...selected] })}
                  className={cn(autoSecondary, "min-h-10 px-3 disabled:opacity-50")}
                >
                  <Icon name="delete" size={18} />
                  Delete
                </button>
                <button
                  type="button"
                  onClick={stopSelecting}
                  className="min-h-10 px-3 text-sm font-medium text-fg-secondary hover:text-fg"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <AlbumPills
                label="Albums"
                options={options}
                value={album}
                onChange={chooseAlbum}
                trailing={(option) =>
                  option.id !== ALL_ALBUM && option.id !== OTHER_ALBUM ? (
                    <Link
                      href={`${SHARE_HREF}?tab=events#event-${option.id}`}
                      aria-label={`QR code for ${option.name}`}
                      title={`QR for ${option.name}`}
                      className={cn(
                        "mr-1 flex size-8 items-center justify-center rounded-full",
                        option.id === album
                          ? "text-on-primary hover:bg-white/15"
                          : "text-fg-secondary hover:bg-subtle",
                      )}
                    >
                      <Icon name="qr" size={16} />
                    </Link>
                  ) : null
                }
              />
              <div className="flex shrink-0 gap-2">
                <label className="flex items-center gap-2 text-sm text-fg-secondary">
                  From
                  <SelectBox
                    value={uploader}
                    onChange={(event) => chooseUploader(event.target.value as UploaderFilter)}
                    className="min-h-10 rounded-lg border border-fg-muted bg-surface px-2 text-sm text-fg"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="team">Our team</option>
                    <option value="guests">Guests</option>
                  </SelectBox>
                </label>
                <button
                  type="button"
                  onClick={() => setSelecting(true)}
                  disabled={page.data.length === 0}
                  className={cn(autoSecondary, "min-h-10 px-3 disabled:opacity-50")}
                >
                  <Icon name="selectBox" size={18} />
                  Select photos
                </button>
              </div>
            </div>
          )}

          {status === "loading" ? (
            <GridSkeleton />
          ) : status === "error" ? (
            <section
              role="alert"
              className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center"
            >
              <Icon name="cloudOff" size={32} className="text-primary" />
              <h2 className="font-heading text-xl font-semibold">
                We couldn&apos;t load your photos
              </h2>
              <p className="text-fg-secondary">Please check your connection and try again.</p>
              <button type="button" onClick={() => void load()} className={cn(autoPrimary, "px-5")}>
                <Icon name="refresh" size={18} />
                Try again
              </button>
            </section>
          ) : empty ? (
            <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
              <Icon name="camera" size={32} className="text-primary" />
              <h2 className="font-heading text-xl font-semibold">
                {uploader === "everyone" ? `No ${current} photos yet` : "No photos match"}
              </h2>
              {album !== ALL_ALBUM && album !== OTHER_ALBUM && uploader === "everyone" && (
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className={cn(autoPrimary, "px-5")}
                >
                  <Icon name="upload" size={18} />
                  Upload to {current}
                </button>
              )}
            </section>
          ) : (
            <>
              <PhotoGrid
                photos={page.data}
                timeZone={timeZone}
                onOpen={setViewer}
                selecting={selecting}
                selected={selected}
                onToggle={toggle}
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
        </>
      )}

      {viewer !== null && (
        <PhotoViewer
          photos={page.data}
          index={viewer}
          timeZone={timeZone}
          onIndex={setViewer}
          onClose={() => setViewer(null)}
          onDelete={(photo) => setPending({ kind: "delete", ids: [photo.id] })}
        />
      )}

      {uploadOpen && (
        <UploadPanel
          albums={albums}
          initialEventId={
            album !== ALL_ALBUM && album !== OTHER_ALBUM ? album : (albums.events[0]?.id ?? null)
          }
          onClose={() => setUploadOpen(false)}
          onUploaded={(photos, target) => {
            setToast(`${photos.length} photo${photos.length === 1 ? "" : "s"} added to ${target}`);
            void load();
          }}
        />
      )}

      {pending?.kind === "delete" && (
        <div className="relative z-[60]">
          <ConfirmDialog
            title={
              pending.ids.length === 1
                ? "Delete this photo?"
                : `Delete ${pending.ids.length} photos?`
            }
            body="They will be permanently removed from your wedding albums and the guest gallery. This cannot be undone."
            cancelLabel="Cancel"
            confirmLabel={
              working
                ? "Deleting…"
                : pending.ids.length === 1
                  ? "Delete photo"
                  : `Delete ${pending.ids.length} photos`
            }
            confirmDisabled={working}
            onCancel={() => setPending(null)}
            onConfirm={() => void confirmPending()}
          />
        </div>
      )}
      {pending?.kind === "move" && (
        <ConfirmDialog
          title={`Move ${pending.ids.length} photo${pending.ids.length === 1 ? "" : "s"}`}
          body="Choose the album they belong in. Guests see them there too."
          cancelLabel="Cancel"
          confirmLabel={working ? "Moving…" : "Move photos"}
          confirmDisabled={working}
          onCancel={() => setPending(null)}
          onConfirm={() => void confirmPending()}
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Album
            <SelectBox
              value={moveTo}
              onChange={(event) => setMoveTo(event.target.value)}
              className="min-h-12 rounded-lg border border-fg-muted bg-surface px-3 text-base font-normal"
            >
              {albums.events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
              <option value="">{OTHER_ALBUM_LABEL}</option>
            </SelectBox>
          </label>
        </ConfirmDialog>
      )}

      {toast && (
        <p
          role="status"
          className="fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-lg bg-fg px-4 py-3 text-sm text-background shadow-lg"
        >
          <Icon name="check" size={18} />
          {toast}
        </p>
      )}
    </div>
  );
}

export function PhotosSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-[1140px] flex-col gap-6 px-4 py-6 lg:px-8 lg:py-10"
      aria-busy="true"
    >
      <div className="h-10 w-40 animate-pulse rounded bg-subtle" />
      <div className="h-10 w-full max-w-xl animate-pulse rounded-full bg-subtle" />
      <GridSkeleton />
    </div>
  );
}
