"use client";

import Image from "next/image";
import { type FormEvent, useState } from "react";

import { submitAuth } from "@/components/auth/submit-auth";
import { Icon } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { RSVP_MESSAGE_MAX, type PublicInvitation } from "@/modules/guests/schemas";

import { countWord, dateRange, eventWhen, shortDate } from "./invite-format";

type Reply = { status: "ATTENDING" | "NOT_ATTENDING"; attendingCount: number; message: string };
type Saved = {
  status: "ATTENDING" | "NOT_ATTENDING";
  attendingCount: number;
  message: string | null;
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * The guest's invitation (Stitch "Guest Invitation — …", PRD 9.10–9.11). One
 * reply covers every event shown; it can be changed from the same link.
 */
export function InvitationView({
  token,
  invitation,
}: {
  token: string;
  invitation: PublicInvitation;
}) {
  const { guest, wedding, events } = invitation;
  const { timeZone } = wedding;
  const couple = `${wedding.groomName} & ${wedding.brideName}`;
  const place = wedding.location;
  const initialSaved: Saved | null =
    guest.rsvpStatus === "PENDING"
      ? null
      : {
          status: guest.rsvpStatus,
          attendingCount: guest.attendingCount ?? 0,
          message: guest.rsvpMessage,
        };
  const [maxGuests, setMaxGuests] = useState(guest.maxGuests);
  const [saved, setSaved] = useState<Saved | null>(initialSaved);
  const [editing, setEditing] = useState(initialSaved === null);
  const [justSent, setJustSent] = useState(false);
  const [reply, setReply] = useState<Reply>(() => ({
    status: initialSaved?.status ?? "ATTENDING",
    attendingCount:
      initialSaved?.status === "ATTENDING" ? initialSaved.attendingCount : guest.maxGuests,
    message: initialSaved?.message ?? "",
  }));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const eventCount = events.length;
  const covers =
    eventCount === 0
      ? "One reply for your whole invitation."
      : eventCount === 1
        ? "One reply for your invited event."
        : `One reply covers all ${countWord(eventCount)} of your invited events.`;

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setError(null);
    setSending(true);
    const outcome = await submitAuth<Saved>(`/api/public/invitations/${token}/rsvp`, {
      status: reply.status,
      attendingCount: reply.status === "ATTENDING" ? reply.attendingCount : 0,
      ...(reply.message.trim() ? { message: reply.message.trim() } : {}),
    });
    setSending(false);
    if (outcome.ok) {
      setSaved(outcome.data);
      setEditing(false);
      setJustSent(true);
      return;
    }
    // A 429 carries `details.retryAfterSeconds`, so submitAuth reports it as "fields".
    if (
      outcome.kind === "rate-limited" ||
      (outcome.kind === "fields" && "retryAfterSeconds" in outcome.fieldErrors)
    ) {
      return setError("Please wait a few minutes before changing your reply again.");
    }
    if (outcome.kind === "fields") {
      // The party size changed meanwhile: show the new limit, keep the rest.
      const message = Object.values(outcome.fieldErrors)[0] ?? "Please check your reply.";
      const limit = /up to (\d+)/.exec(message);
      if (limit) {
        const max = Number(limit[1]);
        setMaxGuests(max);
        setReply((r) => ({ ...r, attendingCount: Math.min(r.attendingCount, max) }));
      }
      return setError(message);
    }
    if (outcome.kind === "not-found") return window.location.reload();
    if (outcome.kind === "conflict") return setError(outcome.message);
    setError(
      outcome.kind === "offline"
        ? "You seem to be offline. Your choices are kept: please try again."
        : "We couldn't send your reply. Please try again.",
    );
  }

  return (
    <div className="min-h-dvh bg-background text-fg">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <span className="font-heading text-lg font-semibold text-primary">Make My Marriage</span>
        <span className="text-xs tracking-wide text-fg-secondary">Personal Invitation</span>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-16 sm:px-6">
        <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
          <div className="relative aspect-[4/5] w-full sm:aspect-[16/9]">
            <Image
              src="/invite/welcome.jpg"
              alt="A festive courtyard entrance decorated with flowers and diyas"
              fill
              priority
              sizes="(min-width: 640px) 672px, 100vw"
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#2b1d24]/85 via-[#2b1d24]/25 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-6 text-white sm:p-8">
              <p className="text-[11px] font-medium tracking-[0.2em] uppercase opacity-90">
                Together with their families
              </p>
              <h1 className="font-heading text-4xl leading-tight font-semibold text-white drop-shadow-sm sm:text-5xl">
                {couple}
              </h1>
              <p className="text-sm opacity-90">
                {`${dateRange(wedding.weddingDate, events, timeZone)}${place ? ` · ${place}` : ""}`}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-3 p-6 sm:p-8">
            <h2 className="font-heading text-2xl font-semibold">{`Namaste, ${guest.name}`}</h2>
            <p className="leading-relaxed text-fg-secondary">
              {`With the blessings of our families, we warmly invite you and your party (up to ${maxGuests} ${
                maxGuests === 1 ? "guest" : "guests"
              }) to ${place ? `join us in ${place} and ` : ""}celebrate together.`}
            </p>
            {wedding.welcomeMessage ? (
              <p className="border-l-2 border-primary/40 pl-4 font-heading text-lg leading-relaxed text-fg italic">
                {wedding.welcomeMessage}
              </p>
            ) : null}
          </div>
        </section>

        <section aria-labelledby="events-title" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 id="events-title" className="font-heading text-2xl font-semibold">
              Your events
            </h2>
            {eventCount > 0 ? (
              <span className="text-xs text-fg-secondary">
                {`${eventCount} ${eventCount === 1 ? "celebration" : "celebrations"}`}
              </span>
            ) : null}
          </div>
          {eventCount === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-surface px-5 py-6 text-sm text-fg-secondary">
              The couple is still finalising the celebrations. Your invitation details will appear
              here soon.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {events.map((event) => (
                <li
                  key={`${event.name}-${event.startsAt}`}
                  className="flex flex-col gap-1 rounded-xl border border-border bg-surface px-5 py-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-fg-secondary">
                      {eventWhen(event.startsAt, timeZone)}
                    </p>
                    {event.dressCode ? (
                      <span className="rounded-full bg-primary-tint px-3 py-0.5 text-xs text-fg">
                        {event.dressCode}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="font-heading text-xl font-semibold">{event.name}</h3>
                  {event.venueName || event.address ? (
                    <p className="flex items-start gap-1 text-sm text-fg-secondary">
                      <Icon name="pin" size={16} className="mt-0.5 shrink-0 text-primary" />
                      <span>
                        {[event.venueName, event.address].filter(Boolean).join(", ")}{" "}
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            [event.venueName, event.address, place].filter(Boolean).join(", "),
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="whitespace-nowrap text-primary underline-offset-2 hover:underline"
                        >
                          Open in Maps
                        </a>
                      </span>
                    </p>
                  ) : null}
                  {event.description ? (
                    <p className="text-sm text-fg-secondary">{event.description}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="rsvp-title"
          className="flex flex-col gap-5 rounded-2xl border border-border bg-surface p-6 sm:p-8"
        >
          {!editing && saved ? (
            <div role="status" className="flex flex-col items-center gap-3 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-primary-tint text-primary">
                <Icon name="heart" size={24} />
              </span>
              <h2 id="rsvp-title" className="font-heading text-2xl font-semibold">
                {saved.status === "ATTENDING"
                  ? justSent
                    ? `Thank you, ${firstName(guest.name)}!`
                    : "Your reply"
                  : justSent
                    ? `We'll miss you, ${firstName(guest.name)}.`
                    : "Your reply"}
              </h2>
              <p className="text-fg-secondary">
                {saved.status === "ATTENDING"
                  ? `Your RSVP has been saved. We can't wait to celebrate with you${place ? ` in ${place}` : ""}.`
                  : "Thank you for letting us know."}
              </p>
              <div className="flex w-full flex-col gap-1 rounded-xl bg-subtle px-5 py-4 text-left">
                <span className="text-xs text-fg-secondary">Your reply</span>
                <span className="font-medium">
                  {saved.status === "ATTENDING"
                    ? `Attending · ${saved.attendingCount} ${saved.attendingCount === 1 ? "guest" : "guests"}`
                    : "Not attending"}
                </span>
                {eventCount ? (
                  <span className="text-sm text-fg-secondary">
                    {events.map((e) => e.name).join(" · ")}
                  </span>
                ) : null}
                {saved.message ? (
                  <span className="text-sm text-fg italic">{`“${saved.message}”`}</span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                  setJustSent(false);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium hover:bg-subtle"
              >
                <Icon name="edit" size={18} />
                Change reply
              </button>
            </div>
          ) : (
            <form noValidate onSubmit={(e) => void send(e)} className="flex flex-col gap-5">
              <div className="flex flex-col gap-1">
                <h2 id="rsvp-title" className="font-heading text-2xl font-semibold">
                  {saved ? "Update your RSVP" : "Your RSVP"}
                </h2>
                <p className="text-sm text-fg-secondary">
                  {covers}
                  {wedding.rsvpBy ? ` Please respond by ${shortDate(wedding.rsvpBy)}.` : ""}
                </p>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-error-bg px-4 py-3 text-sm text-error-fg"
                >
                  <Icon name="info" size={18} className="shrink-0" />
                  {error}
                </p>
              ) : null}

              <div
                role="radiogroup"
                aria-labelledby="rsvp-title"
                className="grid gap-3 sm:grid-cols-2"
              >
                {(
                  [
                    { value: "ATTENDING", label: "Joyfully accept", icon: "check" },
                    { value: "NOT_ATTENDING", label: "Regretfully decline", icon: "decline" },
                  ] as const
                ).map((choice) => {
                  const selected = reply.status === choice.value;
                  return (
                    <button
                      key={choice.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setReply((r) => ({ ...r, status: choice.value }))}
                      className={cn(
                        "inline-flex min-h-14 items-center justify-center gap-2 rounded-xl border text-base transition-colors",
                        selected
                          ? "border-primary bg-primary-tint font-medium text-fg"
                          : "border-border bg-background text-fg-secondary hover:text-fg",
                      )}
                    >
                      <Icon name={choice.icon} size={20} />
                      {choice.label}
                    </button>
                  );
                })}
              </div>

              {reply.status === "ATTENDING" ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-subtle px-4 py-3">
                  <div className="flex flex-col">
                    <span id="count-label" className="text-sm font-medium">
                      How many are coming?
                    </span>
                    <span className="text-xs text-fg-secondary">
                      {`Up to ${maxGuests} ${maxGuests === 1 ? "guest" : "guests"} on your invitation`}
                    </span>
                  </div>
                  <div
                    className="flex items-center gap-2"
                    role="group"
                    aria-labelledby="count-label"
                  >
                    <button
                      type="button"
                      disabled={reply.attendingCount <= 1}
                      onClick={() =>
                        setReply((r) => ({
                          ...r,
                          attendingCount: Math.max(1, r.attendingCount - 1),
                        }))
                      }
                      className="flex size-11 items-center justify-center rounded-lg border border-control-border bg-surface disabled:opacity-40"
                    >
                      <Icon name="minus" size={20} />
                      <span className="sr-only">Fewer</span>
                    </button>
                    <output
                      aria-live="polite"
                      className="flex h-11 w-14 items-center justify-center rounded-lg border border-control-border bg-surface text-lg tabular-nums"
                    >
                      {reply.attendingCount}
                    </output>
                    <button
                      type="button"
                      disabled={reply.attendingCount >= maxGuests}
                      onClick={() =>
                        setReply((r) => ({
                          ...r,
                          attendingCount: Math.min(maxGuests, r.attendingCount + 1),
                        }))
                      }
                      className="flex size-11 items-center justify-center rounded-lg border border-control-border bg-surface disabled:opacity-40"
                    >
                      <Icon name="plus" size={20} />
                      <span className="sr-only">More</span>
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-1">
                <label htmlFor="rsvp-message" className="text-sm font-medium">
                  {`Message for ${couple} (optional)`}
                </label>
                <textarea
                  id="rsvp-message"
                  rows={3}
                  maxLength={RSVP_MESSAGE_MAX}
                  value={reply.message}
                  onChange={(e) => setReply((r) => ({ ...r, message: e.target.value }))}
                  placeholder="Dietary preferences, arrival details, or warm wishes…"
                  className="rounded-lg border border-control-border bg-background px-4 py-3 text-base placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
                />
              </div>

              <div className="flex flex-col gap-2 sm:flex-row-reverse">
                <button
                  type="submit"
                  aria-disabled={sending}
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-primary text-base font-medium text-on-primary hover:bg-primary-hover"
                >
                  {sending ? <Spinner size="sm" label={null} /> : null}
                  {sending ? "Sending…" : saved ? "Update RSVP" : "Send RSVP"}
                </button>
                {saved ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setError(null);
                    }}
                    className="inline-flex min-h-12 items-center justify-center rounded-lg border border-border px-6 text-sm font-medium hover:bg-subtle"
                  >
                    Cancel
                  </button>
                ) : null}
              </div>
              <p className="text-center text-xs text-fg-secondary">
                You can change your reply any time from this same link.
              </p>
            </form>
          )}
        </section>

        <footer className="pt-4 text-center text-xs text-fg-secondary">
          Made with love on Make My Marriage
        </footer>
      </main>
    </div>
  );
}

export function InvitationUnavailable() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-fg">
      <header className="px-5 py-4 sm:px-8">
        <span className="font-heading text-lg font-semibold text-primary">Make My Marriage</span>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
            <Icon name="linkOff" size={28} />
          </span>
          <h1 className="font-heading text-2xl font-semibold">Invitation unavailable</h1>
          <p className="text-fg-secondary">
            This invitation link is no longer active or may be incomplete. Please reach out to the
            couple&apos;s family if you need a new link.
          </p>
        </div>
      </main>
    </div>
  );
}
