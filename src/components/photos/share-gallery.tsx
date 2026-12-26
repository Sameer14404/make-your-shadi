"use client";

import Link from "next/link";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useEffect, useId, useRef, useState } from "react";

import { copyText } from "@/components/guests/share-dialog";
import { PHOTOS_HREF } from "@/components/auth/auth-routes";
import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { eventWhen } from "@/components/invite/invite-format";
import { longDate } from "@/components/guests/guest-format";
import { cn } from "@/lib/cn";
import type { AlbumView, GallerySettings } from "@/modules/photos/schemas";

export const PRINT_HREF = "/photos/print";

export type ShareWedding = {
  groomName: string;
  brideName: string;
  weddingDate: string;
  city: string | null;
};

/** The QR target for one event: the stable gallery link with that album chosen. */
export function eventGalleryUrl(galleryUrl: string, eventId: string): string {
  const url = new URL(galleryUrl);
  url.searchParams.set("event", eventId);
  return url.toString();
}

export function printHref(eventId?: string): string {
  return eventId ? `${PRINT_HREF}?event=${eventId}` : PRINT_HREF;
}

const fileSafe = (text: string) =>
  text
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

/** A big, quiet-zoned QR code PNG for printing anywhere. */
export function downloadQr(canvas: HTMLCanvasElement | null, name: string) {
  if (!canvas) return;
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = `${fileSafe(name)}-qr.png`;
  link.click();
}

/** Draws the A5 table card (Stitch "Printable table card") as a PNG. */
function downloadCard(
  qr: HTMLCanvasElement | null,
  card: { eyebrow: string; title: string; body: string },
  name: string,
) {
  if (!qr) return;
  const width = 1480;
  const height = 2100;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return;
  const styles = getComputedStyle(document.documentElement);
  const heading = styles.getPropertyValue("--font-heading").trim() || "serif";
  const body = styles.getPropertyValue("--font-body").trim() || "sans-serif";

  context.fillStyle = "#FBF7F5";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "#7D5A68";
  context.lineWidth = 6;
  context.strokeRect(60, 60, width - 120, height - 120);
  context.lineWidth = 2;
  context.strokeRect(84, 84, width - 168, height - 168);

  context.textAlign = "center";
  context.fillStyle = "#6B5E61";
  context.font = `600 44px ${body}`;
  context.fillText(card.eyebrow.toUpperCase(), width / 2, 300);
  context.fillStyle = "#2B2224";
  context.font = `600 104px ${heading}`;
  context.fillText(card.title, width / 2, 450);

  const size = 820;
  context.fillStyle = "#FFFFFF";
  context.fillRect((width - size) / 2 - 40, 580, size + 80, size + 80);
  context.drawImage(qr, (width - size) / 2, 620, size, size);

  context.fillStyle = "#4A3540";
  context.font = `400 48px ${body}`;
  wrap(context, card.body, width / 2, 1640, 1100, 68);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${fileSafe(name)}-card.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }, "image/png");
}

function wrap(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  max: number,
  line: number,
) {
  let row = "";
  let top = y;
  for (const word of text.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (context.measureText(next).width > max && row) {
      context.fillText(row, x, top);
      row = word;
      top += line;
    } else row = next;
  }
  if (row) context.fillText(row, x, top);
}

function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-1 items-start justify-between gap-4">
      <div>
        <p id={`${id}-label`} className="font-medium">
          {label}
        </p>
        <p id={`${id}-hint`} className="text-sm text-fg-secondary">
          {hint}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-1 h-7 w-12 shrink-0 rounded-full border-2 transition-colors disabled:opacity-50",
          checked ? "border-primary bg-primary" : "border-fg-muted bg-subtle",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-5" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}

/** One printable QR card: preview, plus Download and Print. */
function QrCard({
  id,
  heading,
  subheading,
  badge,
  url,
  card,
  note,
  printLink,
}: {
  id?: string;
  heading: string;
  subheading?: string;
  badge?: string;
  url: string;
  card: { eyebrow: string; title: string; body: string };
  note: string;
  printLink: string;
}) {
  const qrRef = useRef<HTMLCanvasElement>(null);
  return (
    <article
      id={id}
      className="flex scroll-mt-6 flex-col gap-4 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-xl font-semibold">{heading}</h3>
          {subheading && <p className="text-sm text-fg-secondary">{subheading}</p>}
        </div>
        {badge && (
          <span className="shrink-0 rounded-full bg-primary-tint px-2.5 py-1 text-xs font-medium text-primary">
            {badge}
          </span>
        )}
      </div>
      <div className="flex items-center gap-4 rounded-lg bg-subtle/60 p-4">
        <span className="shrink-0 rounded-md bg-white p-2">
          <QRCodeSVG
            value={url}
            size={104}
            marginSize={0}
            fgColor="#2B2224"
            title={`QR code for ${heading}`}
          />
        </span>
        <p className="text-sm text-fg-secondary">{note}</p>
      </div>
      <QRCodeCanvas
        ref={qrRef}
        value={url}
        size={1024}
        marginSize={4}
        fgColor="#2B2224"
        className="hidden"
        aria-hidden="true"
      />
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => downloadCard(qrRef.current, card, heading)}
          className={cn(secondaryClass, "min-h-11")}
        >
          <Icon name="download" size={18} />
          Download
        </button>
        <a href={printLink} target="_blank" rel="noopener" className={cn(primaryClass, "min-h-11")}>
          <Icon name="print" size={18} />
          Print card
        </a>
      </div>
    </article>
  );
}

/**
 * Share gallery & QR codes (Stitch "Share Gallery — Whole Wedding / By
 * Event"). The wedding QR opens every album; each event's QR opens its album
 * with uploads going there (DECISIONS #36).
 */
export function ShareGallery({
  initialSettings,
  events,
  wedding,
  timeZone,
  initialTab,
}: {
  initialSettings: GallerySettings;
  events: AlbumView[];
  wedding: ShareWedding;
  timeZone: string;
  initialTab: "wedding" | "events";
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState(initialTab);
  const [message, setMessage] = useState<string | null>(null);
  const mainQr = useRef<HTMLCanvasElement>(null);
  const couple = `${wedding.groomName} & ${wedding.brideName}`;
  const eyebrow = `${couple} · ${longDate(wedding.weddingDate)}`;

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (initialTab !== "events" || !window.location.hash) return;
    document.querySelector(window.location.hash)?.scrollIntoView({ block: "start" });
  }, [initialTab]);

  async function save(change: Partial<Pick<GallerySettings, "isEnabled" | "guestUploadsEnabled">>) {
    const previous = settings;
    setSettings({ ...settings, ...change });
    setSaving(true);
    try {
      const response = await fetch("/api/gallery/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(change),
      });
      if (!response.ok) throw new Error("save");
      setSettings(((await response.json()) as { data: GallerySettings }).data);
      setMessage("Saved");
    } catch {
      setSettings(previous);
      setMessage("We couldn't save that. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(
    `Share your photos from ${couple}'s wedding! View and add memories here: ${settings.galleryUrl}`,
  )}`;
  const tabClass = (active: boolean) =>
    cn(
      "min-h-11 border-b-2 px-4 text-sm font-medium",
      active ? "border-primary text-fg" : "border-transparent text-fg-secondary hover:text-fg",
    );

  return (
    <div className="mx-auto flex w-full max-w-[1140px] flex-col gap-6 px-4 py-6 lg:px-8 lg:py-10">
      <Link
        href={PHOTOS_HREF}
        className="inline-flex min-h-10 w-fit items-center gap-1.5 text-sm text-fg-secondary hover:text-fg"
      >
        <Icon name="arrowLeft" size={18} />
        Back to photos
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-3xl font-semibold lg:text-4xl">
          Share gallery &amp; QR codes
        </h1>
        <p className="text-fg-secondary">
          {tab === "wedding"
            ? "Let guests view and upload photos by scanning a QR code at your celebrations."
            : "Place event-specific QR cards at each venue so uploads go straight into that album."}
        </p>
      </header>

      <section
        aria-label="Gallery settings"
        className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5 lg:flex-row lg:gap-8"
      >
        <Switch
          label="Gallery open to guests"
          hint="Anyone with the link or QR can browse photos."
          checked={settings.isEnabled}
          disabled={saving}
          onChange={(value) => void save({ isEnabled: value })}
        />
        <div className="hidden w-px bg-border lg:block" />
        <Switch
          label="Guests can upload"
          hint="Guests can add photos directly to event albums."
          checked={settings.guestUploadsEnabled}
          disabled={saving || !settings.isEnabled}
          onChange={(value) => void save({ guestUploadsEnabled: value })}
        />
      </section>
      {!settings.isEnabled && (
        <p role="status" className="rounded-lg bg-pending-bg px-4 py-3 text-sm text-pending-fg">
          The gallery is closed. Your links and QR codes show &quot;This gallery link isn&apos;t
          valid&quot; until you open it again.
        </p>
      )}

      <div role="tablist" aria-label="QR codes" className="flex border-b border-border">
        <button
          type="button"
          role="tab"
          id="tab-wedding"
          aria-selected={tab === "wedding"}
          aria-controls="panel-wedding"
          onClick={() => setTab("wedding")}
          className={tabClass(tab === "wedding")}
        >
          Whole wedding
        </button>
        <button
          type="button"
          role="tab"
          id="tab-events"
          aria-selected={tab === "events"}
          aria-controls="panel-events"
          onClick={() => setTab("events")}
          className={tabClass(tab === "events")}
        >
          By event
        </button>
      </div>

      {tab === "wedding" ? (
        <div
          id="panel-wedding"
          role="tabpanel"
          aria-labelledby="tab-wedding"
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          <article className="flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:p-6">
            <div>
              <h2 className="font-heading text-2xl font-semibold">Main wedding QR code</h2>
              <p className="text-fg-secondary">
                Guests can view all albums and pick which celebration they are uploading to.
              </p>
            </div>
            <span className="mx-auto rounded-lg border border-border bg-white p-4">
              <QRCodeSVG
                value={settings.galleryUrl}
                size={176}
                marginSize={0}
                fgColor="#2B2224"
                title="Wedding gallery QR code"
              />
            </span>
            <QRCodeCanvas
              ref={mainQr}
              value={settings.galleryUrl}
              size={1024}
              marginSize={4}
              fgColor="#2B2224"
              className="hidden"
              aria-hidden="true"
            />
            <div className="flex items-center gap-2 rounded-lg bg-subtle px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-sm text-fg-secondary">
                {settings.galleryUrl}
              </span>
              <button
                type="button"
                onClick={async () =>
                  setMessage(
                    (await copyText(settings.galleryUrl))
                      ? "Link copied"
                      : "Couldn't copy. Please copy the link by hand.",
                  )
                }
                className="inline-flex min-h-10 shrink-0 items-center gap-1 px-2 text-sm font-medium text-primary"
              >
                <Icon name="copy" size={16} />
                Copy
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => downloadQr(mainQr.current, `${couple} gallery`)}
                className={secondaryClass}
              >
                <Icon name="download" size={18} />
                Download QR
              </button>
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className={secondaryClass}
              >
                <Icon name="share" size={18} />
                WhatsApp
              </a>
            </div>
            <p className="text-sm text-fg-secondary">
              This link never changes, so printed cards keep working. Anyone with it can view and
              add photos.
            </p>
          </article>
          <QrCard
            heading="Printable table card"
            badge="A5 / 5×7 in"
            url={settings.galleryUrl}
            card={{
              eyebrow,
              title: "Share the Memories 📸",
              body: "Scan with your phone camera to view photos and upload your favourites.",
            }}
            note="Share the Memories 📸 · Scan with your phone camera to view photos and upload your favourites."
            printLink={printHref()}
          />
        </div>
      ) : (
        <div
          id="panel-events"
          role="tabpanel"
          aria-labelledby="tab-events"
          className="flex flex-col gap-4"
        >
          {events.length === 0 ? (
            <p className="rounded-xl border border-border bg-surface px-5 py-8 text-center text-fg-secondary">
              Add your celebrations on the Events page to get a QR code for each one.
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {events.map((event) => (
                <QrCard
                  key={event.id}
                  id={`event-${event.id}`}
                  heading={`${event.name} Memories 📸`}
                  subheading={eventWhen(event.startsAt, timeZone, true)}
                  badge={`${event.name} album`}
                  url={eventGalleryUrl(settings.galleryUrl, event.id)}
                  card={{
                    eyebrow,
                    title: `${event.name} Memories 📸`,
                    body: `Scan to share your ${event.name} photos with ${couple}.`,
                  }}
                  note={`Scans directly to ${event.name} Memories with the ${event.name} album pre-selected.`}
                  printLink={printHref(event.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {message && (
        <p
          role="status"
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-fg px-4 py-3 text-sm text-background shadow-lg"
        >
          <Icon name="check" size={18} />
          {message}
        </p>
      )}
    </div>
  );
}
