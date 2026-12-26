"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import type { GuestView } from "@/modules/guests/schemas";

import { whatsappMessage, whatsappUrl } from "./guest-format";

export type ShareWedding = {
  groomName: string;
  brideName: string;
  weddingDate: string;
  city: string | null;
};

/** Loads a guest's stable invitation link (API_DESIGN §45). */
export async function fetchInvitationLink(guestId: string): Promise<string | null> {
  const response = await fetch(`/api/guests/${guestId}/invitation-link`, {
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return null;
  return ((await response.json()) as { data: { url: string } }).data.url;
}

/** Copies text; returns false if the browser refuses (the field stays selectable). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * "Share invitation with …" (Stitch "Share WhatsApp Dialog"): the personal
 * link with Copy, and the pre-filled WhatsApp message. Nothing is sent by us.
 */
export function ShareDialog({
  guest,
  wedding,
  onClose,
  onCopied,
}: {
  guest: GuestView;
  wedding: ShareWedding;
  onClose: () => void;
  onCopied: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    const previous = document.activeElement as HTMLElement | null;
    void fetchInvitationLink(guest.id).then((link) => {
      if (!live) return;
      if (link) setUrl(link);
      else setFailed(true);
    });
    dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      live = false;
      previous?.focus?.();
    };
  }, [guest.id]);

  const message = url ? whatsappMessage({ guestName: guest.name, ...wedding, url }) : "";
  const events = guest.invitedEvents.filter((e) => !e.archivedAt).map((e) => e.name);
  const eventsText =
    events.length === 0
      ? "No events yet"
      : events.length === 1
        ? `Invited to ${events[0]}`
        : `Invited to ${events.slice(0, -1).join(", ")} and ${events[events.length - 1]}`;

  async function copy() {
    if (!url) return;
    if (await copyText(url)) onCopied();
    else {
      setCopyFailed(true);
      linkRef.current?.select();
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Tab") {
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input, a[href]") ??
          [],
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-fg/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        onKeyDown={onKeyDown}
        className="relative flex w-full flex-col gap-4 rounded-t-2xl bg-surface p-5 shadow-xl sm:max-w-lg sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="share-title" className="font-heading text-xl font-semibold">
              {`Share invitation with ${guest.name}`}
            </h2>
            <p className="text-sm text-fg-secondary">
              {`${eventsText} · Up to ${guest.maxGuests} ${guest.maxGuests === 1 ? "guest" : "guests"}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mt-1 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-subtle"
          >
            <Icon name="close" size={22} />
            <span className="sr-only">Close</span>
          </button>
        </div>

        {failed ? (
          <p role="alert" className="rounded-lg bg-error-bg px-4 py-3 text-sm text-error-fg">
            We couldn&apos;t load this invitation link. Please try again.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor="share-link" className="text-xs font-medium text-fg-secondary">
                Personal invitation link
              </label>
              <div className="flex gap-2">
                <input
                  id="share-link"
                  ref={linkRef}
                  readOnly
                  value={url ?? "Loading…"}
                  onFocus={(e) => e.target.select()}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-control-border bg-subtle px-3 text-sm text-fg"
                />
                <button
                  type="button"
                  onClick={() => void copy()}
                  disabled={!url}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-subtle disabled:opacity-50"
                >
                  <Icon name="copy" size={18} />
                  Copy link
                </button>
              </div>
              {copyFailed ? (
                <p className="text-xs text-fg-secondary">
                  Your browser blocked copying. The link is selected: copy it yourself.
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-fg-secondary">
                Pre-filled WhatsApp message
              </span>
              <p className="rounded-lg bg-primary-tint/60 px-4 py-3 text-sm leading-relaxed break-words text-fg">
                {url ? message : <Spinner size="sm" label="Loading the link" />}
              </p>
            </div>
            <p className="flex items-start gap-1.5 text-xs text-fg-secondary">
              <Icon name="info" size={16} className="shrink-0 text-primary" />
              {`Anyone with this link can see the invitation and reply for ${guest.name}.`}
            </p>
          </>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className={cn(secondaryClass, "sm:w-auto sm:px-6")}
          >
            Close
          </button>
          {url ? (
            <a
              href={whatsappUrl(guest.phone, message)}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(primaryClass, "sm:w-auto sm:px-6")}
            >
              <Icon name="chat" size={20} />
              Open WhatsApp
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
