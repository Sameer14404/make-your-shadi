"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { AuthField } from "@/components/auth/auth-field";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { TextAreaField } from "@/components/onboarding/text-area-field";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { timeZoneLabel } from "@/lib/dates";
import {
  EVENT_DESCRIPTION_MAX,
  EVENT_TYPES,
  EVENT_TYPE_LABELS,
  THEME_PRESETS,
  type EventView,
} from "@/modules/events/schemas";

import {
  type EventFormErrors,
  type EventFormField,
  type EventFormValues,
  createPayload,
  eventWarnings,
  formErrorsFromServer,
  isDirty,
  patchPayload,
  validateEventForm,
  withType,
} from "./event-form";

export type PanelOutcome =
  { kind: "saved"; event: EventView; created: boolean } | { kind: "signed-out" } | { kind: "gone" };

/**
 * Add / Edit event (Stitch "Events — Add & Edit Panel"): a right-hand panel
 * on desktop, full screen with a sticky footer on phones.
 */
export function EventPanel({
  mode,
  initial,
  eventId,
  eventName,
  original,
  timeZone,
  weddingDate,
  onClose,
  onDone,
}: {
  mode: "add" | "edit";
  initial: EventFormValues;
  eventId?: string;
  eventName?: string;
  /** The event as stored, when editing. */
  original?: EventView;
  timeZone: string;
  weddingDate: string;
  onClose: () => void;
  onDone: (outcome: PanelOutcome) => void;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const dirty = isDirty(initial, values);
  const warnings = eventWarnings(values, weddingDate);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    firstFieldRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  function set<K extends EventFormField>(key: K, value: EventFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function requestClose() {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  async function save() {
    if (saving) return;
    const found = validateEventForm(values);
    if (Object.keys(found).length) {
      setErrors(found);
      const first = Object.keys(found)[0];
      dialogRef.current
        ?.querySelector<HTMLElement>(
          `[data-field="${first}"] input, [data-field="${first}"] textarea`,
        )
        ?.focus();
      return;
    }
    if (mode === "edit" && !dirty) return onClose();

    setFailure(null);
    setSaving(true);
    const outcome =
      mode === "add"
        ? await submitAuth<EventView>("/api/events", createPayload(values, timeZone))
        : await submitAuth<EventView>(
            `/api/events/${eventId}`,
            {
              ...patchPayload(initial, values, timeZone, original),
              ...(original ? { version: original.version } : {}),
            },
            fetch,
            "PATCH",
          );
    setSaving(false);

    if (outcome.ok) return onDone({ kind: "saved", event: outcome.data, created: mode === "add" });
    if (outcome.kind === "fields") return setErrors(formErrorsFromServer(outcome.fieldErrors));
    if (outcome.kind === "invalid-credentials") return onDone({ kind: "signed-out" });
    if (outcome.kind === "not-found") return onDone({ kind: "gone" });
    if (outcome.kind === "conflict") {
      return setFailure({
        kind: "server",
        code: outcome.code,
      });
    }
    setFailure(outcome);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  const conflictMessage =
    failure?.kind === "server" && failure.code === "CONFLICT"
      ? "Someone else changed this event while you were editing. Close and reopen it to see the latest version."
      : failure?.kind === "server" && failure.code === "EVENT_ARCHIVED"
        ? "This event was archived meanwhile, so it can't be changed."
        : null;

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
        aria-labelledby="event-panel-title"
        onKeyDown={(event) => {
          if (confirmDiscard) return;
          if (event.key === "Escape") {
            event.preventDefault();
            requestClose();
          } else if (event.key === "Tab") {
            // Keep keyboard focus inside the panel while it's open.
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
            <h2 id="event-panel-title" className="font-heading text-2xl font-semibold">
              {mode === "add" ? "Add event" : "Edit event"}
            </h2>
            {mode === "edit" && eventName ? (
              <p className="truncate text-sm text-fg-secondary">{eventName}</p>
            ) : null}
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
          <fieldset disabled={saving} className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
              {conflictMessage ? (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-error-bg p-3 text-sm text-error-fg"
                >
                  <Icon name="info" size={18} className="shrink-0" />
                  {conflictMessage}
                </p>
              ) : failure ? (
                <FailureBanner
                  failure={failure}
                  onDismiss={() => setFailure(null)}
                  onRetry={() => void save()}
                />
              ) : null}

              <div className="flex flex-col gap-2">
                <span
                  id="event-type-label"
                  className="text-xs font-medium tracking-[0.2px] text-fg-secondary"
                >
                  Event type
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby="event-type-label"
                  className="flex flex-wrap gap-2"
                >
                  {EVENT_TYPES.map((type) => {
                    const selected = values.type === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setValues((v) => withType(v, type))}
                        className={cn(
                          "inline-flex min-h-9 items-center rounded-full border px-3 text-sm transition-colors",
                          selected
                            ? "border-primary bg-primary-tint font-medium text-fg"
                            : "border-border bg-surface text-fg-secondary hover:text-fg",
                        )}
                      >
                        {EVENT_TYPE_LABELS[type]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div data-field="name">
                <AuthField
                  ref={firstFieldRef}
                  label="Event name"
                  value={values.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder="e.g. Mehendi & Haldi"
                  error={errors.name}
                  maxLength={120}
                />
              </div>

              <div data-field="date">
                <AuthField
                  label="Date"
                  type="date"
                  value={values.date}
                  onChange={(e) => set("date", e.target.value)}
                  error={errors.date}
                />
                {warnings.date && !errors.date ? <Note>{warnings.date}</Note> : null}
              </div>

              <div className="flex flex-col gap-1">
                <div className="grid grid-cols-2 gap-3">
                  <div data-field="startTime">
                    <AuthField
                      label="Start time"
                      type="time"
                      value={values.startTime}
                      onChange={(e) => set("startTime", e.target.value)}
                      error={errors.startTime}
                    />
                  </div>
                  <div data-field="endTime">
                    <AuthField
                      label="End time (optional)"
                      type="time"
                      value={values.endTime}
                      onChange={(e) => set("endTime", e.target.value)}
                      error={errors.endTime}
                    />
                  </div>
                </div>
                <p className="text-xs text-fg-secondary">
                  Shown in the wedding&apos;s time zone: {timeZoneLabel(timeZone)}
                </p>
              </div>

              <div data-field="venueName">
                <AuthField
                  label="Venue"
                  value={values.venueName}
                  onChange={(e) => set("venueName", e.target.value)}
                  placeholder="e.g. Lawn Courtyard"
                  error={errors.venueName}
                />
                {warnings.venue && !errors.venueName ? <Note>{warnings.venue}</Note> : null}
              </div>

              <div data-field="address">
                <AuthField
                  label="Address"
                  value={values.address}
                  onChange={(e) => set("address", e.target.value)}
                  placeholder="e.g. Rajpur Road, Dehradun"
                  error={errors.address}
                />
              </div>

              <div data-field="dressCode">
                <AuthField
                  label="Dress code"
                  value={values.dressCode}
                  onChange={(e) => set("dressCode", e.target.value)}
                  placeholder="e.g. Pastels / Traditional"
                  error={errors.dressCode}
                />
              </div>

              <div data-field="theme" className="flex flex-col gap-2">
                <AuthField
                  label="Theme & decor"
                  value={values.theme}
                  onChange={(e) => set("theme", e.target.value)}
                  placeholder="e.g. Marigold garlands & yellow drapes"
                  error={errors.theme}
                />
                <div className="flex flex-wrap gap-2" aria-label="Theme ideas" role="group">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => set("theme", preset.label)}
                      aria-pressed={values.theme === preset.label}
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs transition-colors",
                        values.theme === preset.label
                          ? "border-primary bg-primary-tint text-fg"
                          : "border-border text-fg-secondary hover:text-fg",
                      )}
                    >
                      <Icon name={preset.icon} size={16} />
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div data-field="description">
                <TextAreaField
                  label="Description"
                  rows={3}
                  value={values.description}
                  onChange={(e) => set("description", e.target.value)}
                  placeholder="Anything guests or family should know"
                  error={errors.description}
                  counter={`${values.description.length} / ${EVENT_DESCRIPTION_MAX}`}
                />
              </div>
            </div>

            <div className="flex gap-3 border-t border-border bg-surface px-5 py-4 lg:justify-end">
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
                {saving ? "Saving…" : "Save event"}
              </button>
            </div>
          </fieldset>
        </form>
      </div>

      {confirmDiscard ? (
        <ConfirmDialog
          title={mode === "add" ? "Discard this event?" : "Discard your changes?"}
          body={
            mode === "add"
              ? "You've started a new event. If you close now, it won't be saved."
              : "Your edits to this event won't be saved."
          }
          cancelLabel="Keep editing"
          confirmLabel="Discard"
          onCancel={() => setConfirmDiscard(false)}
          onConfirm={onClose}
        />
      ) : null}
    </div>
  );
}

function Note({ children }: { children: string }) {
  return (
    <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-subtle px-3 py-2 text-xs text-fg-secondary">
      <Icon name="info" size={16} className="shrink-0 text-primary" />
      {children}
    </p>
  );
}
