"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { AuthField } from "@/components/auth/auth-field";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Note } from "@/components/forms/choice-fields";
import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { TextAreaField } from "@/components/onboarding/text-area-field";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import {
  GUEST_NOTES_MAX,
  GUEST_SIDES,
  type GuestEventOption,
  type GuestView,
} from "@/modules/guests/schemas";

import {
  type GuestFormErrors,
  type GuestFormField,
  type GuestFormValues,
  RSVP_PILL,
  createGuestPayload,
  emptyGuestForm,
  eventDay,
  formFromGuest,
  guestErrorsFromServer,
  isGuestDirty,
  patchGuestPayload,
  rsvpText,
  validateGuestForm,
} from "./guest-format";

export type GuestPanelOutcome =
  | { kind: "saved"; guest: GuestView; created: boolean }
  | { kind: "signed-out" }
  | { kind: "gone"; guestId?: string };

const SIDE_CHOICE = { BRIDE: "Bride's side", GROOM: "Groom's side", BOTH: "Both" } as const;

/**
 * Add / Edit guest (Stitch "Guests & RSVP — Add / Edit Guest"): a right-hand
 * panel on desktop, full screen with a sticky footer on phones.
 */
export function GuestPanel({
  guest,
  events,
  timeZone,
  onClose,
  onDone,
  onDelete,
  onShare,
}: {
  guest?: GuestView;
  events: GuestEventOption[];
  timeZone: string;
  onClose: () => void;
  onDone: (outcome: GuestPanelOutcome) => void;
  onDelete?: (guest: GuestView) => void;
  onShare?: (guest: GuestView) => void;
}) {
  const mode = guest ? "edit" : "add";
  const [current, setCurrent] = useState(guest);
  const [initial, setInitial] = useState(() => (guest ? formFromGuest(guest) : emptyGuestForm()));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<GuestFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [conflict, setConflict] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const dirty = isGuestDirty(initial, values);
  const attending = current?.rsvpStatus === "ATTENDING" ? (current.attendingCount ?? 0) : 0;
  // Links already saved to archived events stay listed until unticked.
  const archived = (current?.invitedEvents ?? []).filter(
    (event) => event.archivedAt && !events.some((e) => e.id === event.id),
  );
  const errorCount = Object.values(errors).filter(Boolean).length;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    nameRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  function set<K extends GuestFormField>(key: K, value: GuestFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function toggleEvent(id: string) {
    set(
      "invitedEventIds",
      values.invitedEventIds.includes(id)
        ? values.invitedEventIds.filter((x) => x !== id)
        : [...values.invitedEventIds, id],
    );
  }

  function requestClose() {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  async function save() {
    if (saving) return;
    const found = validateGuestForm(values, attending);
    if (Object.keys(found).length) {
      setErrors(found);
      return;
    }
    if (mode === "edit" && !dirty) return onClose();
    setFailure(null);
    setConflict(false);
    setSaving(true);
    const outcome = current
      ? await submitAuth<GuestView>(
          `/api/guests/${current.id}`,
          { ...patchGuestPayload(initial, values), version: current.version },
          fetch,
          "PATCH",
        )
      : await submitAuth<GuestView>("/api/guests", createGuestPayload(values));
    setSaving(false);
    if (outcome.ok) return onDone({ kind: "saved", guest: outcome.data, created: !current });
    if (outcome.kind === "fields") return setErrors(guestErrorsFromServer(outcome.fieldErrors));
    if (outcome.kind === "invalid-credentials") return onDone({ kind: "signed-out" });
    if (outcome.kind === "not-found") return onDone({ kind: "gone", guestId: current?.id });
    if (outcome.kind === "conflict" && outcome.code === "CONFLICT") return setConflict(true);
    setFailure(outcome.kind === "conflict" ? { kind: "server" } : outcome);
  }

  /** "Reload latest version": their save wins; re-apply yours (DECISIONS #33). */
  async function reload() {
    if (!current) return;
    setReloading(true);
    const response = await fetch(`/api/guests/${current.id}`, { cache: "no-store" }).catch(
      () => null,
    );
    setReloading(false);
    if (response?.status === 404) return onDone({ kind: "gone", guestId: current.id });
    if (response?.status === 401) return onDone({ kind: "signed-out" });
    if (!response?.ok) {
      return setFailure({ kind: navigator.onLine === false ? "offline" : "server" });
    }
    const { data } = (await response.json()) as { data: GuestView };
    const fresh = formFromGuest(data);
    setCurrent(data);
    setInitial(fresh);
    setValues(fresh);
    setErrors({});
    setConflict(false);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  const allSelected =
    events.length > 0 && events.every((e) => values.invitedEventIds.includes(e.id));

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 hidden bg-fg/40 lg:block"
        aria-hidden="true"
        onClick={requestClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-panel-title"
        onKeyDown={(event) => {
          if (confirmDiscard) return;
          if (event.key === "Escape") {
            event.preventDefault();
            requestClose();
          } else if (event.key === "Tab") {
            const focusable = Array.from(
              dialogRef.current?.querySelectorAll<HTMLElement>(
                "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href]",
              ) ?? [],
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
        }}
        className="absolute inset-0 flex flex-col bg-surface lg:left-auto lg:w-[480px] lg:border-l lg:border-border lg:shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id="guest-panel-title" className="font-heading text-2xl font-semibold">
              {mode === "add" ? "Add guest" : "Edit guest"}
            </h2>
            <p className="text-sm text-fg-secondary">
              {mode === "add"
                ? "One entry per family or group. They'll get one invitation link."
                : "Update contact details, party size, and invited events."}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-subtle"
          >
            <Icon name="close" size={22} />
            <span className="sr-only">Close</span>
          </button>
        </div>

        <form noValidate onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <fieldset disabled={saving || reloading} className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
              {conflict ? (
                <div
                  role="alert"
                  className="flex flex-col gap-3 rounded-lg bg-error-bg p-4 text-sm text-error-fg"
                >
                  <p className="flex items-start gap-2">
                    <Icon name="info" size={18} className="shrink-0" />
                    <span>
                      <strong className="font-semibold">Someone else updated this guest.</strong>{" "}
                      Reload the latest version, then make your change again.
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => void reload()}
                    className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-lg border border-error-fg/30 bg-surface px-4 font-medium text-fg hover:bg-subtle"
                  >
                    {reloading ? (
                      <Spinner size="sm" label={null} />
                    ) : (
                      <Icon name="refresh" size={18} />
                    )}
                    Reload latest version
                  </button>
                </div>
              ) : failure ? (
                <FailureBanner
                  failure={failure}
                  onDismiss={() => setFailure(null)}
                  onRetry={() => void save()}
                />
              ) : errorCount > 1 ? (
                <p
                  role="alert"
                  className="flex items-center gap-2 rounded-lg bg-error-bg px-4 py-3 text-sm font-medium text-error-fg"
                >
                  <Icon name="error" size={18} />
                  {`Please fix ${errorCount} fields before saving this guest.`}
                </p>
              ) : null}

              {current ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-subtle px-4 py-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-fg-secondary">RSVP</span>
                    <span
                      className={cn(
                        "w-fit rounded-full px-2.5 py-0.5 text-xs font-medium",
                        RSVP_PILL[current.rsvpStatus],
                      )}
                    >
                      {current.rsvpStatus === "ATTENDING"
                        ? `Attending · ${current.attendingCount} of ${current.maxGuests}`
                        : rsvpText(current)}
                    </span>
                    {current.rsvpMessage ? (
                      <p className="text-sm text-fg italic">{`“${current.rsvpMessage}”`}</p>
                    ) : null}
                    <span className="text-xs text-fg-secondary">
                      Guests answer from their invitation link.
                    </span>
                  </div>
                  {onShare ? (
                    <button
                      type="button"
                      onClick={() => onShare(current)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-background"
                    >
                      <Icon name="share" size={18} />
                      Share invitation
                    </button>
                  ) : null}
                </div>
              ) : null}

              <AuthField
                ref={nameRef}
                label="Guest or family name"
                value={values.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="e.g. Rohan Malhotra or The Kapoor family"
                error={errors.name}
                maxLength={140}
              />
              <AuthField
                label="Email (optional)"
                type="email"
                value={values.email}
                onChange={(e) => set("email", e.target.value)}
                hint="Used to email the invitation later"
                error={errors.email}
                maxLength={254}
              />
              <AuthField
                label="Phone / WhatsApp (optional)"
                type="tel"
                value={values.phone}
                onChange={(e) => set("phone", e.target.value)}
                placeholder="+91 98110 44210"
                hint="With the country code, “Share on WhatsApp” opens their chat directly"
                error={errors.phone}
                maxLength={40}
              />

              <div className="flex flex-col gap-2">
                <span
                  id="side-label"
                  className="text-xs font-medium tracking-[0.2px] text-fg-secondary"
                >
                  Side (optional)
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby="side-label"
                  className="grid grid-cols-3 gap-2"
                >
                  {GUEST_SIDES.map((side) => {
                    const selected = values.side === side;
                    return (
                      <button
                        key={side}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        // Tapping the chosen side again clears it.
                        onClick={() => set("side", selected ? "" : side)}
                        className={cn(
                          "inline-flex min-h-11 items-center justify-center rounded-lg border px-2 text-sm transition-colors",
                          selected
                            ? "border-primary bg-primary-tint font-medium text-fg"
                            : "border-border bg-surface text-fg-secondary hover:text-fg",
                        )}
                      >
                        {SIDE_CHOICE[side]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span
                  id="party-label"
                  className="text-xs font-medium tracking-[0.2px] text-fg-secondary"
                >
                  Party size (max guests allowed)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => set("maxGuests", Math.max(1, values.maxGuests - 1))}
                    className="flex size-11 items-center justify-center rounded-lg border border-control-border hover:bg-subtle"
                  >
                    <Icon name="minus" size={20} />
                    <span className="sr-only">Fewer</span>
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    aria-labelledby="party-label"
                    aria-invalid={errors.maxGuests ? true : undefined}
                    aria-describedby="party-help"
                    value={Number.isNaN(values.maxGuests) ? "" : values.maxGuests}
                    onChange={(e) => set("maxGuests", e.target.valueAsNumber)}
                    className={cn(
                      "min-h-11 w-20 rounded-lg border bg-surface text-center text-base tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none",
                      errors.maxGuests ? "border-error-fg" : "border-control-border",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => set("maxGuests", (values.maxGuests || 0) + 1)}
                    className="flex size-11 items-center justify-center rounded-lg border border-control-border hover:bg-subtle"
                  >
                    <Icon name="plus" size={20} />
                    <span className="sr-only">More</span>
                  </button>
                </div>
                {errors.maxGuests ? (
                  <p
                    id="party-help"
                    className="flex items-start gap-1 text-xs font-medium text-error-fg"
                  >
                    <Icon name="error" size={16} className="shrink-0" />
                    {errors.maxGuests}
                  </p>
                ) : (
                  <p id="party-help" className="text-xs text-fg-secondary">
                    {`Including ${values.name.trim() ? values.name.trim().split(/\s+/)[0] : "the guest"}. They'll choose up to this many.`}
                  </p>
                )}
              </div>

              <fieldset className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <legend className="text-xs font-medium tracking-[0.2px] text-fg-secondary">
                    Events invited to
                  </legend>
                  {events.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        set(
                          "invitedEventIds",
                          allSelected
                            ? values.invitedEventIds.filter(
                                (id) => !events.some((e) => e.id === id),
                              )
                            : [...new Set([...values.invitedEventIds, ...events.map((e) => e.id)])],
                        )
                      }
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {allSelected ? "Clear all" : "Select all"}
                    </button>
                  ) : null}
                </div>
                <p className="text-xs text-fg-secondary">
                  The guest will only see these events on their invitation page.
                </p>
                {events.length === 0 && archived.length === 0 ? (
                  <Note>
                    {
                      "No events yet. You can add the guest now and tick their events once you've added them in Events."
                    }
                  </Note>
                ) : (
                  <div className="flex flex-col gap-1">
                    {[
                      ...events.map((e) => ({ ...e, archived: false })),
                      ...archived.map((e) => ({ ...e, archived: true })),
                    ].map((event) => (
                      <label
                        key={event.id}
                        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-subtle"
                      >
                        <input
                          type="checkbox"
                          checked={values.invitedEventIds.includes(event.id)}
                          onChange={() => toggleEvent(event.id)}
                          className="size-5 accent-primary"
                        />
                        <span className="text-sm">
                          {event.archived ? `${event.name} (archived)` : event.name}
                        </span>
                        <span className="ml-auto text-xs text-fg-secondary">
                          {eventDay(event.startsAt, timeZone)}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
                {archived.length > 0 ? (
                  <Note>An event on this invitation was archived; guests no longer see it.</Note>
                ) : null}
                {errors.invitedEventIds ? (
                  <p className="flex items-start gap-1 text-xs font-medium text-error-fg">
                    <Icon name="error" size={16} className="shrink-0" />
                    {errors.invitedEventIds}
                  </p>
                ) : null}
              </fieldset>

              <TextAreaField
                label="Private notes (optional)"
                rows={3}
                value={values.notes}
                onChange={(e) => set("notes", e.target.value)}
                placeholder="Meal preference, travel plans… Only your team sees this."
                error={errors.notes}
                counter={`${values.notes.length} / ${GUEST_NOTES_MAX}`}
              />
            </div>

            <div className="flex items-center gap-3 border-t border-border bg-surface px-5 py-4">
              {current && onDelete ? (
                <button
                  type="button"
                  onClick={() => onDelete(current)}
                  className="mr-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-fg-secondary hover:bg-subtle hover:text-fg"
                >
                  <Icon name="delete" size={18} />
                  Remove
                </button>
              ) : null}
              <div className="flex flex-1 gap-3 lg:flex-none">
                <button
                  type="button"
                  onClick={requestClose}
                  className={cn(secondaryClass, "lg:w-auto lg:px-6")}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={cn(primaryClass, "lg:w-auto lg:px-6")}
                  aria-disabled={saving}
                >
                  {saving ? <Spinner size="sm" label={null} /> : null}
                  {saving ? "Saving…" : "Save guest"}
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      </div>

      {confirmDiscard ? (
        <ConfirmDialog
          title="Discard unsaved changes?"
          body={
            current
              ? `You have unsaved edits for ${current.name}. If you leave now, your changes won't be saved.`
              : "You've started a new guest. If you leave now, it won't be saved."
          }
          cancelLabel="Keep editing"
          confirmLabel="Discard changes"
          onCancel={() => setConfirmDiscard(false)}
          onConfirm={onClose}
        />
      ) : null}
    </div>
  );
}
