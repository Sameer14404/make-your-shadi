"use client";

/* Signed Cloudinary URLs are already resized by Cloudinary; next/image would
   only proxy them again, so the site uses plain <img>. */
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { Icon } from "@/components/icons";
import { eventWhen } from "@/components/invite/invite-format";
import { cn } from "@/lib/cn";
import { formatWeddingDate, zonedToUtc } from "@/lib/dates";
import type { PublicWebsite, WebsitePhotoView } from "@/modules/website/schemas";

import { eventIcon, eventTone, themeStyle } from "./site-theme";

/**
 * The public wedding website (PRD 9.18–9.19), from the Stitch "Wedding
 * Website" designs. The same content in every theme; only colours change.
 * Used by /w/[slug] and the couple's own preview.
 */
export function WeddingSite({ site, preview = false }: { site: PublicWebsite; preview?: boolean }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const names = `${site.brideName} & ${site.groomName}`;
  const dateLine = [formatWeddingDate(site.weddingDate), site.place].filter(Boolean).join(" · ");
  const story = site.sections.story ? site.photos.slice(0, 3) : [];
  const memories = site.sections.photos ? site.photos.slice(story.length) : [];
  const royal = site.theme === "ROYAL";

  return (
    <div
      style={themeStyle(site.theme)}
      className="min-h-dvh bg-[var(--w-page)] font-body text-[var(--w-text)] antialiased"
    >
      {preview && (
        <p className="sticky top-0 z-30 bg-cocoa px-4 py-2 text-center text-sm text-white">
          Preview — this is how guests will see your website.
        </p>
      )}
      <Garland />
      <div className="mx-auto max-w-[1120px] px-3 py-4 sm:px-6 sm:py-8">
        <div className="overflow-hidden rounded-[20px] border-2 border-[var(--w-frame)] bg-[var(--w-card)] shadow-sm">
          <div className="m-1.5 overflow-hidden rounded-[14px] border border-[var(--w-line)] sm:m-2">
            <header
              className={cn(
                "flex flex-col items-center gap-4 px-4 pb-6 pt-8 text-center sm:px-10 sm:pt-10",
                royal && "bg-[var(--w-hero-bg)]",
              )}
            >
              <Kalash />
              {site.blessingLine && (
                <p
                  lang="sa"
                  className="font-heading text-lg tracking-wide text-[var(--w-hero-text)] opacity-90"
                >
                  {site.blessingLine}
                </p>
              )}
              <h1 className="max-w-[680px] font-heading text-4xl font-semibold leading-[1.15] text-[var(--w-hero-text)] sm:text-5xl">
                {names}
                <span className="mt-2 block text-2xl font-normal italic sm:text-3xl">
                  are getting married
                </span>
              </h1>
              <p
                className={cn(
                  "text-base sm:text-lg",
                  royal ? "text-[#F3DEC0]" : "text-[var(--w-muted)]",
                )}
              >
                {dateLine}
              </p>
              {site.cover && (
                <div
                  className={cn(
                    "relative mt-2 w-full overflow-hidden border-2 border-[var(--w-frame)]",
                    royal ? "rounded-t-[220px] rounded-b-[16px]" : "rounded-[16px]",
                  )}
                >
                  <img
                    src={site.cover.viewUrl}
                    alt={`${names}`}
                    className="h-[300px] w-full object-cover sm:h-[460px]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#3A1219]/40 via-transparent to-transparent" />
                </div>
              )}
              {site.sections.countdown && <Countdown site={site} />}
            </header>

            {(site.welcomeMessage || site.signedBy) && (
              <>
                <Divider />
                <section className="mx-auto flex max-w-[740px] flex-col items-center gap-4 px-5 py-6 text-center sm:px-10">
                  <h2 className="font-heading text-3xl text-[var(--w-heading)]">
                    With the blessings of our families
                  </h2>
                  {site.welcomeMessage && (
                    <p className="whitespace-pre-line text-lg leading-relaxed">
                      {site.welcomeMessage}
                    </p>
                  )}
                  {site.signedBy && (
                    <div className="flex flex-col items-center gap-1 pt-2">
                      <p className="font-heading text-xl italic text-[var(--w-accent)]">
                        {site.signedBy}
                      </p>
                      <p className="text-sm text-[var(--w-muted)]">With love from both families</p>
                    </div>
                  )}
                </section>
              </>
            )}

            {story.length > 0 && (
              <Section eyebrow="Our journey" title="Our story">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-center sm:gap-6">
                  {story.map((photo, index) => (
                    <figure
                      key={photo.id}
                      className={cn(
                        "flex flex-col gap-2 rounded-[14px] border border-[var(--w-line)] bg-[var(--w-soft)] p-2 sm:w-1/3 sm:max-w-[320px]",
                        index === 1 && "sm:mt-6",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setViewing(index)}
                        className="overflow-hidden rounded-[10px]"
                        aria-label={`Open photo${photo.caption ? `: ${photo.caption}` : ""}`}
                      >
                        <img
                          src={photo.thumbUrl}
                          alt={photo.caption ?? ""}
                          loading="lazy"
                          className={cn(
                            "h-[260px] w-full object-cover",
                            royal ? "rounded-t-[120px]" : "",
                          )}
                        />
                      </button>
                      {photo.caption && (
                        <figcaption className="px-1 pb-1 text-center font-heading text-lg text-[var(--w-heading)]">
                          {photo.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              </Section>
            )}

            {site.events.length > 0 && (
              <Section eyebrow="Schedule" title="The celebrations" divider>
                <ol className="flex flex-wrap justify-center gap-4 lg:gap-6">
                  {site.events.map((event) => {
                    const tone = eventTone(event.type);
                    return (
                      <li
                        key={event.id}
                        style={{ background: tone.bg, borderColor: tone.border }}
                        className="flex w-full flex-col justify-between gap-4 rounded-[16px] border-2 p-5 sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-1rem)]"
                      >
                        <div className="flex flex-col gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              style={{ background: tone.chipBg, color: tone.chipText }}
                              className="rounded-full px-3 py-1 text-sm font-medium"
                            >
                              {eventWhen(event.startsAt, site.timeZone, true)}
                            </span>
                            <span style={{ color: tone.icon }}>
                              <Icon name={eventIcon(event.type)} size={22} />
                            </span>
                          </div>
                          <h3 style={{ color: tone.title }} className="font-heading text-2xl">
                            {event.name}
                          </h3>
                          {event.description && (
                            <p className="whitespace-pre-line text-[15px] text-[#4A3A2E]">
                              {event.description}
                            </p>
                          )}
                        </div>
                        {(event.venueName || event.address || event.dressCode || event.mapsUrl) && (
                          <dl
                            style={{ borderColor: tone.border }}
                            className="flex flex-col gap-1 border-t pt-3 text-[15px] text-[#3B2A22]"
                          >
                            {(event.venueName || event.address) && (
                              <div>
                                <dt className="inline font-semibold">Venue: </dt>
                                <dd className="inline">
                                  {[event.venueName, event.address].filter(Boolean).join(", ")}
                                </dd>
                              </div>
                            )}
                            {event.dressCode && (
                              <div>
                                <dt className="inline font-semibold">Dress code: </dt>
                                <dd className="inline">{event.dressCode}</dd>
                              </div>
                            )}
                            {event.mapsUrl && (
                              <a
                                href={event.mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: tone.chipText }}
                                className="mt-1 inline-flex w-fit items-center gap-1 font-medium underline-offset-4 hover:underline"
                              >
                                <Icon name="pin" size={18} /> View map
                              </a>
                            )}
                          </dl>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </Section>
            )}

            {site.livestream && (
              <section className="px-4 py-6 sm:px-10">
                <div className="flex flex-col gap-6 rounded-[16px] border-2 border-[var(--w-frame)] bg-[var(--w-soft)] p-5 sm:p-8 lg:flex-row lg:items-center">
                  <div className="flex max-w-[440px] flex-col gap-3">
                    <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#D49AA5] bg-[#F9ECEF] px-3 py-1 text-sm text-[#6B1829]">
                      <span className="size-2 rounded-full bg-[#8C2335]" aria-hidden />
                      Live on YouTube
                    </span>
                    <h2 className="font-heading text-3xl text-[var(--w-heading)]">
                      Watch the wedding live
                    </h2>
                    <p>
                      For friends and family joining us from afar, the ceremony will be streamed
                      live on YouTube.
                    </p>
                    <a
                      href={site.livestream.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex min-h-11 w-fit items-center gap-2 rounded-lg bg-[var(--w-button)] px-5 font-medium text-white hover:bg-[var(--w-button-hover)]"
                    >
                      <Icon name="play" size={20} /> Watch on YouTube
                    </a>
                  </div>
                  <div className="aspect-video w-full overflow-hidden rounded-[12px] border-2 border-[var(--w-ornament)] bg-[#2B1519] lg:flex-1">
                    <iframe
                      src={site.livestream.embedUrl}
                      title="Wedding live stream"
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="size-full"
                    />
                  </div>
                </div>
              </section>
            )}

            {memories.length > 0 && (
              <Section eyebrow="Curated moments" title="Photo memories" divider>
                <p className="-mt-4 mb-6 text-center text-[var(--w-muted)]">
                  Tap any photo to open full screen.
                </p>
                <div className="columns-2 gap-3 sm:columns-3 sm:gap-4">
                  {memories.map((photo, index) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setViewing(story.length + index)}
                      className="mb-3 block w-full overflow-hidden rounded-[12px] border border-[var(--w-frame)] bg-[var(--w-soft)] sm:mb-4"
                      aria-label={`Open photo${photo.caption ? `: ${photo.caption}` : ""}`}
                    >
                      <img
                        src={photo.thumbUrl}
                        alt={photo.caption ?? ""}
                        loading="lazy"
                        className={cn(
                          "w-full object-cover",
                          index % 3 === 0 ? "h-[280px]" : "h-[200px]",
                        )}
                      />
                    </button>
                  ))}
                </div>
              </Section>
            )}

            <footer className="mt-4 flex flex-col items-center gap-2 border-t border-[var(--w-line)] bg-[var(--w-soft)] px-6 py-10 text-center">
              <Diya />
              <h2 className="font-heading text-3xl text-[var(--w-heading)]">
                We can&apos;t wait to celebrate with you.
              </h2>
              <p className="text-[var(--w-muted)]">
                With love, {names} · {formatWeddingDate(site.weddingDate)}
              </p>
            </footer>
          </div>
        </div>
        <p className="py-6 text-center text-sm text-[var(--w-muted)]">Made with Make My Marriage</p>
      </div>
      {viewing !== null && (
        <PhotoViewer
          photos={[...story, ...memories]}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}

function Section({
  eyebrow,
  title,
  divider = false,
  children,
}: {
  eyebrow: string;
  title: string;
  divider?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {divider && <Divider />}
      <section className="px-4 py-6 sm:px-10">
        <div className="mb-8 flex flex-col items-center gap-1 text-center">
          <span className="text-sm uppercase tracking-widest text-[var(--w-eyebrow)]">
            {eyebrow}
          </span>
          <h2 className="font-heading text-3xl text-[var(--w-heading)] sm:text-4xl">{title}</h2>
        </div>
        {children}
      </section>
    </>
  );
}

/** The moment to count down to: the wedding ceremony if there is one, else the wedding day. */
function countdownTarget(site: PublicWebsite): number {
  const ceremony = site.events.find((event) => event.type === "WEDDING");
  if (ceremony) return new Date(ceremony.startsAt).getTime();
  return zonedToUtc(site.weddingDate, "00:00", site.timeZone).getTime();
}

function Countdown({ site }: { site: PublicWebsite }) {
  const target = countdownTarget(site);
  // Empty until mounted, so the server and browser render the same thing.
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, target - Date.now()));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [target]);

  if (left === 0) {
    return (
      <p className="mt-2 rounded-[14px] border border-[var(--w-frame)] bg-[var(--w-soft)] px-6 py-4 font-heading text-2xl text-[var(--w-heading)]">
        The celebrations have begun!
      </p>
    );
  }
  const seconds = Math.floor((left ?? 0) / 1000);
  const parts = [
    [Math.floor(seconds / 86400), "Days"],
    [Math.floor(seconds / 3600) % 24, "Hours"],
    [Math.floor(seconds / 60) % 60, "Minutes"],
    [seconds % 60, "Seconds"],
  ] as const;
  return (
    <div
      className="mt-2 flex w-full max-w-[640px] flex-col items-center gap-2 rounded-[14px] border border-[var(--w-frame)] bg-[var(--w-soft)] px-4 py-4 sm:px-6"
      role="timer"
      aria-live="off"
    >
      <p className="text-sm uppercase tracking-widest text-[var(--w-accent)]">
        Counting down to the pheras
      </p>
      <div className="grid w-full grid-cols-4">
        {parts.map(([value, label], index) => (
          <div
            key={label}
            className={cn(
              "flex flex-col items-center py-1",
              index < 3 && "border-r border-[var(--w-line)]",
            )}
          >
            <span className="font-heading text-3xl tabular-nums text-[var(--w-heading)] sm:text-4xl">
              {left === null ? "–" : String(value).padStart(2, "0")}
            </span>
            <span className="text-xs text-[var(--w-muted)] sm:text-sm">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PhotoViewer({
  photos,
  index,
  onIndex,
  onClose,
}: {
  photos: WebsitePhotoView[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const photo = photos[index];
  const go = useCallback(
    (step: number) => onIndex((index + step + photos.length) % photos.length),
    [index, onIndex, photos.length],
  );

  useEffect(() => {
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [go, onClose]);

  if (!photo) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      className="fixed inset-0 z-50 flex flex-col bg-[#1E0E11]/95 text-white"
      onTouchStart={(event) => {
        touchX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const start = touchX.current;
        const end = event.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start === null || end === undefined || Math.abs(end - start) < 40) return;
        go(end < start ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-sm text-white/80">
          {index + 1} of {photos.length}
        </span>
        <button
          ref={close}
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-11 items-center justify-center rounded-full hover:bg-white/10"
        >
          <Icon name="close" size={24} />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16">
        <img
          src={photo.viewUrl}
          alt={photo.caption ?? ""}
          className="max-h-full max-w-full rounded-lg object-contain"
        />
        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous photo"
              className="absolute left-2 hidden size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:flex"
            >
              <Icon name="chevronLeft" size={28} />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next photo"
              className="absolute right-2 hidden size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:flex"
            >
              <Icon name="chevronRight" size={28} />
            </button>
          </>
        )}
      </div>
      <p className="min-h-14 px-4 py-4 text-center font-heading text-lg">{photo.caption}</p>
    </div>
  );
}

// Ornaments (decorative only) -------------------------------------------------------------------

function Garland() {
  const flowers = Array.from({ length: 28 }, (_, i) => i);
  return (
    <div
      aria-hidden
      className="w-full overflow-hidden border-b border-[var(--w-line)] bg-[var(--w-soft)]"
    >
      <svg
        viewBox="0 0 1120 44"
        preserveAspectRatio="xMidYMin slice"
        className="mx-auto h-11 w-full"
      >
        <path d="M0 6 Q 280 30 560 6 T 1120 6" fill="none" stroke="#6E8B3D" strokeWidth="2" />
        {flowers.map((i) => {
          const x = 20 + i * 40;
          const y = 6 + 12 * Math.sin((x / 1120) * Math.PI * 2) ** 2 + 6;
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="7" fill={i % 2 ? "#E89D1A" : "#F2B530"} />
              <circle cx={x} cy={y} r="3" fill="#C25E00" />
              {i % 4 === 0 && <path d={`M${x} ${y + 7} l-4 10 l4 -3 l4 3 z`} fill="#4F7942" />}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Kalash() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-12 text-[var(--w-ornament)]">
      <path d="M17 12 q7 -8 14 0" fill="none" stroke="#4F7942" strokeWidth="2" />
      <circle cx="24" cy="9" r="4" fill="#E89D1A" />
      <path
        d="M14 16 h20 l-2 4 q8 6 6 14 q-2 8 -14 8 q-12 0 -14 -8 q-2 -8 6 -14 z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M13 30 h22" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function Divider() {
  return (
    <div aria-hidden className="flex items-center justify-center gap-4 px-6 py-4 sm:px-10">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[var(--w-frame)]" />
      <svg viewBox="0 0 40 20" className="h-5 w-10 text-[var(--w-ornament)]">
        <path
          d="M20 2 q6 8 0 16 q-6 -8 0 -16 z M4 10 q8 -6 12 0 q-4 6 -12 0 z M36 10 q-8 -6 -12 0 q4 6 12 0 z"
          fill="currentColor"
        />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[var(--w-frame)]" />
    </div>
  );
}

function Diya() {
  return (
    <svg aria-hidden viewBox="0 0 48 40" className="h-10 w-12">
      <path d="M24 4 q6 8 0 14 q-6 -6 0 -14 z" fill="#E89D1A" />
      <path d="M6 22 q18 16 36 0 q-4 -4 -18 -4 q-14 0 -18 4 z" fill="var(--w-ornament)" />
    </svg>
  );
}

/** Shown for an unknown or unpublished address (and to anyone who hasn't the link). */
export function WebsiteUnavailable() {
  return (
    <div
      style={themeStyle("CLASSIC")}
      className="flex min-h-dvh flex-col bg-[var(--w-page)] font-body text-[var(--w-text)]"
    >
      <Garland />
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <Kalash />
        <h1 className="max-w-md font-heading text-3xl text-[var(--w-heading)]">
          This wedding website isn&apos;t available yet
        </h1>
        <p className="max-w-sm text-[var(--w-muted)]">
          Please check the link with the couple who shared it.
        </p>
        <Divider />
      </main>
      <p className="py-6 text-center text-sm text-[var(--w-muted)]">Made with Make My Marriage</p>
    </div>
  );
}
