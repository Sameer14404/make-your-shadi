"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";

import { Icon } from "@/components/icons";
import { eventWhen } from "@/components/invite/invite-format";
import { cn } from "@/lib/cn";
import type { PublicWebsite } from "@/modules/website/schemas";

/**
 * The website's live stream (DECISIONS #43). YouTube streams it; the page
 * plays it inside a themed frame. Timing comes from the WEDDING event:
 * a "starting soon" cover before, the player at the top of the page while
 * live, and the recording afterwards.
 */

export type LivePhase = "anytime" | "soon" | "live" | "after";

/** Live from 30 minutes before the ceremony until 5 hours after it starts. */
export const LIVE_FROM_MS = 30 * 60 * 1000;
export const LIVE_UNTIL_MS = 5 * 60 * 60 * 1000;

export function livePhase(startsAt: string | null, now: number | null): LivePhase {
  if (!startsAt || now === null) return "anytime";
  const start = new Date(startsAt).getTime();
  if (now < start - LIVE_FROM_MS) return "soon";
  if (now <= start + LIVE_UNTIL_MS) return "live";
  return "after";
}

/** The current time, ticking; null until mounted so server and browser agree. */
export function useNow(everyMs: number): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, everyMs);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [everyMs]);
  return now;
}

type Stream = NonNullable<PublicWebsite["livestream"]>;

export function LiveSection({
  site,
  stream,
  phase,
  atTop = false,
}: {
  site: PublicWebsite;
  stream: Stream;
  phase: LivePhase;
  atTop?: boolean;
}) {
  const when = stream.startsAt ? eventWhen(stream.startsAt, site.timeZone) : null;
  const heading =
    phase === "live"
      ? "We're live — join us!"
      : phase === "after"
        ? "Missed it? Watch the wedding"
        : "Watch the wedding live";
  const text =
    phase === "live"
      ? "The celebrations are happening right now. Press play to be with us."
      : phase === "after"
        ? "Relive the ceremony — the full recording is right here."
        : "For friends and family joining us from afar, the ceremony will be streamed live right here.";

  return (
    <section
      id="watch-live"
      aria-labelledby="watch-live-title"
      className={cn("flex flex-col items-center gap-5 px-3 sm:px-10", atTop ? "pb-2 pt-2" : "py-8")}
    >
      <div className="flex flex-col items-center gap-2 text-center">
        <LiveBadge phase={phase} when={when} />
        <h2
          id="watch-live-title"
          className={cn(
            "font-heading text-3xl sm:text-4xl",
            atTop ? "text-[var(--w-hero-text)]" : "text-[var(--w-heading)]",
          )}
        >
          {heading}
        </h2>
        <p
          className={cn(
            "max-w-[560px]",
            atTop ? "text-[var(--w-hero-text)] opacity-90" : "text-[var(--w-muted)]",
          )}
        >
          {text}
        </p>
      </div>
      <LiveFrame theme={site.theme} glowing={phase === "live"}>
        {phase === "soon" && stream.startsAt ? (
          <StartingSoon site={site} startsAt={stream.startsAt} />
        ) : (
          <iframe
            src={stream.embedUrl}
            title="Wedding live stream"
            loading={atTop ? "eager" : "lazy"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 size-full"
          />
        )}
      </LiveFrame>
      <a
        href={stream.youtubeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline",
          atTop ? "text-[var(--w-hero-text)]" : "text-[var(--w-accent)]",
        )}
      >
        <Icon name="external" size={16} /> Having trouble? Open on YouTube
      </a>
    </section>
  );
}

function LiveBadge({ phase, when }: { phase: LivePhase; when: string | null }) {
  if (phase === "live") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-[#B3122E] px-3 py-1 text-sm font-semibold uppercase tracking-wider text-white shadow">
        <span className="relative flex size-2.5" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2.5 rounded-full bg-white" />
        </span>
        Live now
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[#D49AA5] bg-[#F9ECEF] px-3 py-1 text-sm text-[#6B1829]">
      <Icon name="video" size={16} />
      {phase === "after" ? "Recording" : when ? `Live stream · ${when}` : "Live on YouTube"}
    </span>
  );
}

/** A 16:9 player inside an ornate frame in the theme's colours. */
function LiveFrame({
  theme,
  glowing,
  children,
}: {
  theme: PublicWebsite["theme"];
  glowing: boolean;
  children: React.ReactNode;
}) {
  const royal = theme === "ROYAL";
  return (
    <div
      className={cn(
        "relative w-full max-w-[900px] border-2 border-[var(--w-frame)] bg-[var(--w-soft)] p-2 sm:p-3",
        royal ? "rounded-t-[48px] rounded-b-[18px] sm:rounded-t-[96px]" : "rounded-[22px]",
        glowing && "shadow-[0_0_0_4px_rgba(179,18,46,0.15),0_12px_40px_rgba(107,24,41,0.25)]",
      )}
    >
      <Corner className="left-1 top-1" />
      <Corner className="right-1 top-1 rotate-90" />
      <Corner className="bottom-1 right-1 rotate-180" />
      <Corner className="bottom-1 left-1 -rotate-90" />
      <div
        className={cn(
          "relative aspect-video w-full overflow-hidden border border-[var(--w-ornament)] bg-[#1E0E11]",
          royal ? "rounded-t-[40px] rounded-b-[12px] sm:rounded-t-[84px]" : "rounded-[14px]",
        )}
      >
        {children}
      </div>
    </div>
  );
}

function Corner({ className }: { className: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={cn(
        "pointer-events-none absolute z-10 size-5 text-[var(--w-ornament)] sm:size-7",
        className,
      )}
    >
      <path d="M2 2 h9 q-1 4 -5 5 q-1 4 -4 4 z" fill="currentColor" />
      <circle cx="12" cy="3" r="1.4" fill="currentColor" />
      <circle cx="3" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

function StartingSoon({ site, startsAt }: { site: PublicWebsite; startsAt: string }) {
  const now = useNow(1000);
  const left = Math.max(0, new Date(startsAt).getTime() - (now ?? 0));
  const seconds = Math.floor(left / 1000);
  const parts = [
    [Math.floor(seconds / 86400), "Days"],
    [Math.floor(seconds / 3600) % 24, "Hrs"],
    [Math.floor(seconds / 60) % 60, "Mins"],
    [seconds % 60, "Secs"],
  ] as const;
  return (
    <div className="absolute inset-0">
      {site.cover ? (
        <img src={site.cover.viewUrl} alt="" className="size-full object-cover" />
      ) : (
        <div className="size-full bg-[radial-gradient(circle_at_50%_30%,#8C2335,#3A1219)]" />
      )}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#1E0E11]/60 px-4 text-center text-white sm:gap-4">
        <span className="flex size-12 items-center justify-center rounded-full border-2 border-white/80 bg-white/10 sm:size-16">
          <Icon name="video" size={28} />
        </span>
        <p className="font-heading text-xl sm:text-3xl">The live stream begins soon</p>
        <p className="text-sm text-white/85 sm:text-base">{eventWhen(startsAt, site.timeZone)}</p>
        <div className="grid grid-cols-4 gap-2 sm:gap-4" role="timer" aria-live="off">
          {parts.map(([value, label]) => (
            <div
              key={label}
              className="flex min-w-12 flex-col items-center rounded-lg bg-white/15 px-2 py-1 sm:min-w-16 sm:py-2"
            >
              <span className="font-heading text-lg tabular-nums sm:text-2xl">
                {now === null ? "–" : String(value).padStart(2, "0")}
              </span>
              <span className="text-[11px] text-white/80 sm:text-xs">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
