"use client";

/* Signed Cloudinary URLs are already resized by Cloudinary; next/image would
   only proxy them again, so these components use plain <img>. */
/* eslint-disable @next/next/no-img-element */

import type React from "react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";

import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { cn } from "@/lib/cn";
import {
  ALL_ALBUM,
  OTHER_ALBUM,
  OTHER_ALBUM_LABEL,
  type AlbumSummary,
  type PhotoView,
} from "@/modules/photos/schemas";

import { fileSize, shortDay, shortName, type UploadItem } from "./photo-client";

/** The shared button styles without their full width (cn doesn't merge classes). */
export const autoPrimary = primaryClass.replace("w-full", "w-auto");
export const autoSecondary = secondaryClass.replace("w-full", "w-auto");

/**
 * A native select with our own arrow, like the other forms' Select: the
 * browser's arrow is hidden so it looks the same everywhere.
 */
export function SelectBox({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block">
      <select
        {...props}
        className={cn(
          "w-full appearance-none rounded-lg border border-fg-muted bg-surface pr-10 pl-3 text-fg disabled:opacity-60",
          className,
        )}
      />
      <Icon
        name="expand"
        size={20}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-fg-secondary"
      />
    </span>
  );
}

/* ---------- album pills ---------- */

export type AlbumOption = { id: string; name: string; count: number };

/** "All photos", each active event, then "Other memories" when it has photos. */
export function albumOptions(albums: AlbumSummary, allLabel = "All photos"): AlbumOption[] {
  return [
    { id: ALL_ALBUM, name: allLabel, count: albums.total },
    ...albums.events.map((event) => ({ id: event.id, name: event.name, count: event.count })),
    ...(albums.other > 0
      ? [{ id: OTHER_ALBUM, name: OTHER_ALBUM_LABEL, count: albums.other }]
      : []),
  ];
}

export function albumName(albums: AlbumSummary, album: string): string {
  if (album === ALL_ALBUM) return "All photos";
  if (album === OTHER_ALBUM) return OTHER_ALBUM_LABEL;
  return albums.events.find((event) => event.id === album)?.name ?? "Album";
}

export function AlbumPills({
  options,
  value,
  onChange,
  label,
  trailing,
  showCounts = true,
}: {
  options: AlbumOption[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  /** Extra control per event pill, e.g. the QR shortcut. */
  trailing?: (option: AlbumOption) => ReactNode;
  showCounts?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0"
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <div
            key={option.id}
            className={cn(
              "flex shrink-0 items-center rounded-full border text-sm transition-colors",
              active
                ? "border-primary bg-primary text-on-primary"
                : "border-border bg-surface text-fg hover:border-fg-muted",
            )}
          >
            <button
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.id)}
              className="flex min-h-10 items-center gap-1.5 rounded-full px-4 font-medium"
            >
              {option.name}
              {showCounts && (
                <span className={active ? "text-on-primary/80" : "text-fg-secondary"}>
                  {option.count}
                </span>
              )}
            </button>
            {trailing?.(option)}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- the grid ---------- */

export function PhotoGrid({
  photos,
  timeZone,
  onOpen,
  selecting = false,
  selected,
  onToggle,
  captions = true,
}: {
  photos: PhotoView[];
  timeZone: string;
  onOpen: (index: number) => void;
  selecting?: boolean;
  selected?: ReadonlySet<string>;
  onToggle?: (id: string) => void;
  captions?: boolean;
}) {
  return (
    <ul className="grid grid-cols-3 gap-1 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-4">
      {photos.map((photo, index) => {
        const isSelected = selected?.has(photo.id) ?? false;
        const who =
          photo.uploaderType === "GUEST"
            ? shortName(photo.uploaderName)
            : (photo.uploaderName ?? "the team");
        const label = `${photo.album} photo by ${who}`;
        return (
          <li
            key={photo.id}
            className={cn(
              "group relative overflow-hidden rounded-md bg-subtle sm:rounded-lg sm:border sm:bg-surface",
              isSelected ? "ring-2 ring-primary sm:border-primary" : "sm:border-border",
            )}
          >
            <button
              type="button"
              onClick={() => (selecting ? onToggle?.(photo.id) : onOpen(index))}
              aria-label={
                selecting ? `${isSelected ? "Deselect" : "Select"} ${label}` : `Open ${label}`
              }
              aria-pressed={selecting ? isSelected : undefined}
              className="block w-full text-left"
            >
              <img
                src={photo.thumbUrl}
                alt=""
                loading="lazy"
                className="aspect-square w-full object-cover sm:aspect-[4/3]"
              />
              {captions && (
                <span className="hidden items-center justify-between gap-2 px-3 py-2 text-xs text-fg-secondary sm:flex">
                  <span className="truncate">By {who}</span>
                  <span className="shrink-0">{shortDay(photo.createdAt, timeZone)}</span>
                </span>
              )}
            </button>
            <span className="pointer-events-none absolute left-2 top-2 hidden rounded bg-surface/90 px-1.5 py-0.5 text-[11px] font-medium text-fg sm:inline">
              {photo.album}
            </span>
            {selecting && (
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute right-2 top-2 flex size-6 items-center justify-center rounded border-2",
                  isSelected
                    ? "border-primary bg-primary text-on-primary"
                    : "border-white bg-black/20",
                )}
              >
                {isSelected && <Icon name="tick" size={16} />}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function GridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <ul aria-hidden="true" className="grid grid-cols-3 gap-1 sm:gap-3 lg:grid-cols-4 lg:gap-4">
      {Array.from({ length: count }, (_, index) => (
        <li
          key={index}
          className="aspect-square animate-pulse rounded-lg bg-subtle sm:aspect-[4/3]"
        />
      ))}
    </ul>
  );
}

/* ---------- the full-screen viewer ---------- */

export function PhotoViewer({
  photos,
  index,
  timeZone,
  onIndex,
  onClose,
  onDelete,
}: {
  photos: PhotoView[];
  index: number;
  timeZone: string;
  onIndex: (index: number) => void;
  onClose: () => void;
  /** Members only. */
  onDelete?: (photo: PhotoView) => void;
}) {
  const photo = photos[index];
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<number | null>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  if (!photo) return null;
  const go = (step: number) => {
    const next = index + step;
    if (next >= 0 && next < photos.length) onIndex(next);
  };

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") onClose();
    else if (event.key === "ArrowLeft") go(-1);
    else if (event.key === "ArrowRight") go(1);
    else if (event.key === "Tab") {
      const items = dialogRef.current?.querySelectorAll<HTMLElement>(
        "button:not([disabled]), a[href]",
      );
      if (!items?.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  const who =
    photo.uploaderType === "GUEST"
      ? (photo.uploaderName ?? "a guest")
      : (photo.uploaderName ?? "the team");
  const darkButton =
    "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-sm font-medium text-white hover:bg-white/20";

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${photo.album}, photo ${index + 1} of ${photos.length}`}
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-50 flex flex-col bg-[#1E1519]/95 text-white"
    >
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <Icon name="close" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-lg font-semibold text-white">{photo.album}</p>
          <p className="truncate text-xs text-white/70">
            Photo {index + 1} of {photos.length} · By {who} · {shortDay(photo.createdAt, timeZone)}
          </p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <a href={photo.downloadUrl} download className={darkButton}>
            <Icon name="download" size={18} />
            Download
          </a>
          {onDelete && (
            <button type="button" onClick={() => onDelete(photo)} className={darkButton}>
              <Icon name="delete" size={18} />
              Delete
            </button>
          )}
        </div>
      </header>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center p-4"
        onTouchStart={(event) => (touchStart.current = event.touches[0]?.clientX ?? null)}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          const end = event.changedTouches[0]?.clientX;
          if (start !== null && end !== undefined && Math.abs(end - start) > 50)
            go(end < start ? 1 : -1);
          touchStart.current = null;
        }}
      >
        <img
          key={photo.id}
          src={photo.viewUrl}
          alt={`${photo.album} photo by ${who}`}
          className="max-h-full max-w-full rounded-md object-contain"
        />
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={index === 0}
          aria-label="Previous photo"
          className="absolute left-4 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 sm:flex"
        >
          <Icon name="chevronLeft" />
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={index === photos.length - 1}
          aria-label="Next photo"
          className="absolute right-4 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 sm:flex"
        >
          <Icon name="chevronRight" />
        </button>
      </div>

      <footer className="border-t border-white/10 px-4 py-3">
        <div className="mb-3 flex justify-center gap-2 sm:hidden">
          <a href={photo.downloadUrl} download className={cn(darkButton, "flex-1 justify-center")}>
            <Icon name="download" size={18} />
            Download
          </a>
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(photo)}
              className={cn(darkButton, "flex-1 justify-center")}
            >
              <Icon name="delete" size={18} />
              Delete
            </button>
          )}
        </div>
        <p className="mb-2 text-center text-xs text-white/60 sm:hidden">Swipe to see more</p>
        <div className="hidden justify-center gap-2 overflow-x-auto sm:flex">
          {photos.slice(Math.max(0, index - 4), index + 5).map((item) => {
            const at = photos.indexOf(item);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onIndex(at)}
                aria-label={`Photo ${at + 1}`}
                aria-current={at === index}
                className={cn(
                  "shrink-0 overflow-hidden rounded",
                  at === index ? "ring-2 ring-white" : "opacity-60 hover:opacity-100",
                )}
              >
                <img src={item.thumbUrl} alt="" className="h-12 w-16 object-cover" />
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );
}

/* ---------- upload progress ---------- */

export function uploadCounts(items: UploadItem[]) {
  const done = items.filter((item) => item.status === "done").length;
  const failed = items.filter((item) => item.status === "failed").length;
  const busy = items.some((item) => item.status === "waiting" || item.status === "uploading");
  return { done, failed, busy, total: items.length };
}

export function UploadRows({ items, onRetry }: { items: UploadItem[]; onRetry?: () => void }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center gap-3 rounded-lg border border-border bg-surface p-2"
        >
          <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded bg-subtle text-fg-secondary">
            {item.photo ? (
              <img src={item.photo.thumbUrl} alt="" className="size-full object-cover" />
            ) : (
              <Icon name="image" size={20} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate font-medium">{item.file.name}</span>
              <span
                className={cn(
                  "shrink-0 text-xs",
                  item.status === "done" && "text-done-fg",
                  item.status === "failed" && "text-declined-fg",
                  (item.status === "waiting" || item.status === "uploading") && "text-fg-secondary",
                )}
              >
                {item.status === "done"
                  ? "Done"
                  : item.status === "failed"
                    ? "Failed"
                    : item.status === "waiting"
                      ? "Waiting"
                      : `${item.progress}%`}
              </span>
            </div>
            {item.status === "failed" ? (
              <p className="text-xs text-declined-fg">{item.error}</p>
            ) : (
              <div
                role="progressbar"
                aria-label={`Uploading ${item.file.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={item.progress}
                className="mt-1 h-1.5 overflow-hidden rounded-full bg-subtle"
              >
                <div
                  className={cn(
                    "h-full rounded-full",
                    item.status === "done" ? "bg-done-fg" : "bg-primary",
                  )}
                  style={{ width: `${item.progress}%` }}
                />
              </div>
            )}
            <p className="sr-only">{fileSize(item.file.size)}</p>
          </div>
        </li>
      ))}
      {onRetry &&
        items.some(
          (item) =>
            item.status === "failed" &&
            item.error &&
            !item.error.startsWith("Please choose") &&
            !item.error.startsWith("Each photo"),
        ) && (
          <li>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-10 text-sm font-medium text-primary underline underline-offset-4"
            >
              Try again
            </button>
          </li>
        )}
    </ul>
  );
}
