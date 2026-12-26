"use client";

import { type DragEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { cn } from "@/lib/cn";
import {
  MAX_PHOTOS_PER_BATCH,
  OTHER_ALBUM_LABEL,
  type AlbumSummary,
  type PhotoView,
} from "@/modules/photos/schemas";

import { newUploadItems, runUploads, type UploadItem } from "./photo-client";
import { UploadRows, autoSecondary, uploadCounts, SelectBox } from "./photo-parts";

export const ACCEPT_PHOTOS = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
const ENDPOINTS = { uploadUrl: "/api/photos/upload-url", confirmUrl: "/api/photos" };

/**
 * "Upload photos" (Stitch "Photos — Upload Panel"): a right-hand panel on
 * desktop, full screen on phones. Photos go straight to Cloudinary, three at a time.
 */
export function UploadPanel({
  albums,
  initialEventId,
  onClose,
  onUploaded,
}: {
  albums: AlbumSummary;
  initialEventId: string | null;
  onClose: () => void;
  /** Called once a batch finishes, with the photos that were saved. */
  onUploaded: (photos: PhotoView[], album: string) => void;
}) {
  const [eventId, setEventId] = useState<string>(initialEventId ?? "");
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const counts = uploadCounts(items);
  const { done, failed, total } = counts;
  // Photos waiting before the first press aren't uploading yet.
  const busy = started && counts.busy;
  const ready = items.filter((item) => item.status === "waiting").length;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  function addFiles(files: File[]) {
    const room = MAX_PHOTOS_PER_BATCH - items.length;
    setNotice(
      files.length > room
        ? `You can add up to ${MAX_PHOTOS_PER_BATCH} photos at a time. The first ${Math.max(room, 0)} were added.`
        : null,
    );
    if (room <= 0) return;
    setItems((current) => [...current, ...newUploadItems(files.slice(0, room))]);
  }

  const update = (id: string, change: Partial<UploadItem>) =>
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));

  const albumLabel = albums.events.find((event) => event.id === eventId)?.name ?? OTHER_ALBUM_LABEL;

  async function start(list = items) {
    setStarted(true);
    const saved: PhotoView[] = [];
    await runUploads(list, ENDPOINTS, { eventId: eventId || null }, (id, change) => {
      if (change.photo) saved.push(change.photo);
      update(id, change);
    });
    if (saved.length) onUploaded(saved, albumLabel);
  }

  function retry() {
    const again = items.map((item) =>
      item.status === "failed" && fileTypeOk(item)
        ? { ...item, status: "waiting" as const, progress: 0, error: undefined }
        : item,
    );
    setItems(again);
    void start(again);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles([...event.dataTransfer.files]);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !busy) onClose();
  }

  const finished = started && !busy && total > 0;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-fg/30" onKeyDown={onKeyDown}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-title"
        className="flex h-full w-full flex-col bg-surface lg:max-w-[480px] lg:border-l lg:border-border"
      >
        <header className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2
            id="upload-title"
            ref={headingRef}
            tabIndex={-1}
            className="font-heading text-xl font-semibold outline-none"
          >
            Upload photos
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="flex size-10 items-center justify-center rounded-full hover:bg-subtle disabled:opacity-40"
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Add to album
            <SelectBox
              value={eventId}
              onChange={(event) => setEventId(event.target.value)}
              disabled={started}
              className="min-h-12 rounded-lg border border-fg-muted bg-surface px-3 text-base font-normal disabled:opacity-60"
            >
              {albums.events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.name}
                </option>
              ))}
              <option value="">{OTHER_ALBUM_LABEL} (no event)</option>
            </SelectBox>
          </label>

          {!started && (
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                "flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center",
                dragging ? "border-primary bg-primary-tint" : "border-fg-muted bg-subtle/50",
              )}
            >
              <span className="flex size-11 items-center justify-center rounded-full bg-primary-tint text-primary">
                <Icon name="photo" />
              </span>
              <p className="font-medium">Drop photos here or browse from your device</p>
              <p className="text-sm text-fg-secondary">
                JPG, PNG, WebP or HEIC · up to 10 MB each · up to {MAX_PHOTOS_PER_BATCH} at a time
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className={cn(autoSecondary, "mt-1 px-5")}
              >
                Choose files
              </button>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={ACCEPT_PHOTOS}
                className="sr-only"
                tabIndex={-1}
                aria-label="Choose photos"
                onChange={(event) => {
                  addFiles([...(event.target.files ?? [])]);
                  event.target.value = "";
                }}
              />
            </div>
          )}

          {notice && (
            <p role="status" className="text-sm text-fg-secondary">
              {notice}
            </p>
          )}

          {total > 0 && (
            <section aria-labelledby="upload-progress" className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between text-sm">
                <h3 id="upload-progress" className="font-medium">
                  {started
                    ? `Uploading ${total} photo${total === 1 ? "" : "s"}`
                    : `${total} photo${total === 1 ? "" : "s"} selected`}
                </h3>
                {started && (
                  <span role="status" className="text-fg-secondary">
                    {done} of {total} done{failed ? ` · ${failed} failed` : ""}
                  </span>
                )}
              </div>
              <UploadRows items={items} onRetry={!busy ? retry : undefined} />
            </section>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-border px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={cn(secondaryClass, "sm:w-auto sm:px-6 disabled:opacity-50")}
          >
            {finished ? "Close" : "Cancel"}
          </button>
          {!finished && (
            <button
              type="button"
              onClick={() => void start()}
              disabled={busy || ready === 0}
              className={cn(
                primaryClass,
                "sm:w-auto sm:px-6 disabled:cursor-not-allowed disabled:opacity-50",
              )}
            >
              {busy
                ? "Uploading…"
                : ready
                  ? `Upload ${ready} photo${ready === 1 ? "" : "s"}`
                  : "Upload photos"}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

/** Files refused for their type or size can't succeed on a retry. */
function fileTypeOk(item: UploadItem): boolean {
  return !item.error?.startsWith("Please choose") && !item.error?.startsWith("Each photo");
}
