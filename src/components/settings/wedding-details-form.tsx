"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from "react";
import { z } from "zod";

import { AuthBanner } from "@/components/auth/auth-banner";
import { AuthField } from "@/components/auth/auth-field";
import { AFTER_AUTH_HREF, ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { useLeaveGuard } from "@/components/layout/leave-guard";
import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { TextAreaField } from "@/components/onboarding/text-area-field";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { countdownLabel, isDateOnly } from "@/lib/dates";
import {
  DESCRIPTION_MAX,
  NAME_MAX,
  PAST_DATE_MESSAGE,
  TITLE_MAX,
  type UpdateWeddingInput,
  type WeddingDetails,
  createWeddingSchema,
  defaultWeddingTitle,
  locationSchema,
  weddingDateSchema,
} from "@/modules/weddings/schemas";

import { DiscardDialog } from "./confirm-dialog";
import {
  SettingsShell,
  WEDDING_DETAILS_DESCRIPTION,
  WEDDING_DETAILS_TITLE,
} from "./settings-shell";

/**
 * Settings → Wedding details (Stitch "Wedding Details — …" screens, PRD 9.25).
 * Sends only the fields that changed (PATCH /api/wedding). Leaving with
 * unsaved changes asks first.
 */

type Field =
  "brideName" | "groomName" | "weddingDate" | "rsvpBy" | "city" | "title" | "description";
type Values = Record<Field, string>;
type Errors = Partial<Record<Field, string>>;

const FIELD_ORDER: Field[] = [
  "brideName",
  "groomName",
  "weddingDate",
  "rsvpBy",
  "city",
  "title",
  "description",
];

const lengthLimit = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer`);

/** The same rules (and messages) as the API, checked in the browser first. */
const formSchema = z.object({
  brideName: createWeddingSchema.shape.brideName,
  groomName: createWeddingSchema.shape.groomName,
  weddingDate: weddingDateSchema,
  rsvpBy: z.string(),
  city: locationSchema.shape.formattedAddress,
  title: lengthLimit(TITLE_MAX),
  description: lengthLimit(DESCRIPTION_MAX),
});

function toValues(wedding: WeddingDetails): Values {
  return {
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    weddingDate: wedding.weddingDate,
    rsvpBy: wedding.rsvpBy ?? "",
    city: wedding.location.formattedAddress ?? "",
    // No stored title shows the default one (DECISIONS #23).
    title: wedding.title ?? defaultWeddingTitle(wedding.brideName, wedding.groomName),
    description: wedding.description ?? "",
  };
}

function changedFields(values: Values, saved: Values): Field[] {
  return FIELD_ORDER.filter((field) => values[field].trim() !== saved[field].trim());
}

function toPayload(values: Values, fields: Field[]): UpdateWeddingInput {
  const payload: UpdateWeddingInput = {};
  for (const field of fields) {
    if (field === "city") payload.location = { formattedAddress: values.city };
    else if (field === "rsvpBy") payload.rsvpBy = values.rsvpBy || null;
    else payload[field] = values[field];
  }
  return payload;
}

/** "location.formattedAddress" → the City field. */
function toField(path: string): Field | null {
  if (path === "location" || path.startsWith("location.")) return "city";
  return (FIELD_ORDER as string[]).includes(path) ? (path as Field) : null;
}

export function WeddingDetailsForm({
  wedding,
  websiteAddress,
  today,
}: {
  wedding: WeddingDetails;
  /** e.g. "makemymarriage.in/w/princi-akshay-14022027". */
  websiteAddress: string;
  /** Today in the wedding's time zone (YYYY-MM-DD). */
  today: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const bannersRef = useRef<HTMLDivElement>(null);

  const [saved, setSaved] = useState<Values>(() => toValues(wedding));
  const [values, setValues] = useState<Values>(saved);
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<BannerFailure | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);

  const changed = changedFields(values, saved);
  const dirty = changed.length > 0;

  // Closing or reloading the tab with unsaved changes asks the browser to confirm.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Save is pressed at the bottom (on phones, the sticky bar) but the result
  // banner sits under the heading: bring it into view so it isn't missed.
  const showingBanner = savedBanner || banner !== null;
  useEffect(() => {
    if (!showingBanner) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    bannersRef.current?.scrollIntoView?.({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "nearest",
    });
  }, [showingBanner, banner]);

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setSavedBanner(false);
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function showErrors(next: Errors) {
    setErrors(next);
    const first = FIELD_ORDER.find((field) => next[field]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  function validate(): Errors {
    const result = formSchema.safeParse(values);
    const next: Errors = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as Field;
        next[field] ??= issue.message;
      }
    }
    // A new date must be today or later; an unchanged past date is fine (DECISIONS #26).
    if (!next.weddingDate && changed.includes("weddingDate") && values.weddingDate < today) {
      next.weddingDate = PAST_DATE_MESSAGE;
    }
    return next;
  }

  async function save() {
    if (saving || !dirty) return;
    const invalid = validate();
    if (Object.keys(invalid).length > 0) return showErrors(invalid);

    setSaving(true);
    setBanner(null);
    setSavedBanner(false);
    const outcome = await submitAuth<WeddingDetails>(
      "/api/wedding",
      toPayload(values, changed),
      fetch,
      "PATCH",
    );
    setSaving(false);

    if (outcome.ok) {
      const next = toValues(outcome.data);
      setSaved(next);
      setValues(next);
      setErrors({});
      setSavedBanner(true);
      return;
    }
    switch (outcome.kind) {
      case "fields":
        return showErrors(
          Object.fromEntries(
            Object.entries(outcome.fieldErrors).flatMap(([path, message]) => {
              const field = toField(path);
              return field ? [[field, message]] : [];
            }),
          ),
        );
      case "invalid-credentials":
        // 401: the session ended while editing.
        return router.replace(loginHref("expired"));
      case "not-found":
        // The membership or wedding is gone.
        return router.replace(ONBOARDING_HREF);
      default:
        return setBanner(outcome);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  function leave(href: string) {
    if (dirty) setLeaveTo(href);
    else router.push(href);
  }

  // The shell's menu links ask before leaving too.
  useLeaveGuard(
    dirty
      ? (href) => {
          setLeaveTo(href);
          return true;
        }
      : null,
  );

  function onBack(event: MouseEvent<HTMLAnchorElement>) {
    if (!dirty) return;
    event.preventDefault();
    setLeaveTo(AFTER_AUTH_HREF);
  }

  const dateChangedToPast = changed.includes("weddingDate") && values.weddingDate < today;
  const countdown =
    isDateOnly(values.weddingDate) && !dateChangedToPast
      ? countdownLabel(values.weddingDate, today)
      : null;

  return (
    <SettingsShell
      title={WEDDING_DETAILS_TITLE}
      description={WEDDING_DETAILS_DESCRIPTION}
      onBack={onBack}
    >
      <div ref={bannersRef} className="flex scroll-mt-4 flex-col gap-4 empty:hidden">
        {savedBanner ? (
          <AuthBanner tone="success" onDismiss={() => setSavedBanner(false)}>
            Wedding details saved.
          </AuthBanner>
        ) : null}
        {banner ? (
          <FailureBanner
            failure={banner}
            onDismiss={() => setBanner(null)}
            onRetry={() => void save()}
          />
        ) : null}
      </div>

      <form
        ref={formRef}
        onSubmit={onSubmit}
        noValidate
        aria-busy={saving || undefined}
        aria-label="Wedding details"
        className="flex flex-col lg:mb-0 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-8"
      >
        <div className="flex flex-col gap-6 rounded-xl border border-border bg-surface p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
          <Section title="The couple">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <AuthField
                label="Bride's name"
                name="brideName"
                autoComplete="off"
                readOnly={saving}
                value={values.brideName}
                onChange={(e) => update("brideName", e.target.value)}
                error={errors.brideName}
                maxLength={NAME_MAX}
              />
              <AuthField
                label="Groom's name"
                name="groomName"
                autoComplete="off"
                readOnly={saving}
                value={values.groomName}
                onChange={(e) => update("groomName", e.target.value)}
                error={errors.groomName}
                maxLength={NAME_MAX}
              />
            </div>
          </Section>

          <hr className="border-border" />

          <Section title="Date and place">
            <div className="flex flex-col gap-2">
              <AuthField
                label="Wedding date"
                name="weddingDate"
                type="date"
                min={today}
                readOnly={saving}
                hint="Your main wedding day. Haldi, Mehndi and other events are managed in Events."
                value={values.weddingDate}
                onChange={(e) => update("weddingDate", e.target.value)}
                error={errors.weddingDate}
              />
              {countdown ? (
                <span className="inline-flex items-center gap-1 self-start rounded-full bg-primary-tint px-4 py-1 text-xs font-medium text-fg tabular-nums">
                  <Icon name="schedule" size={16} className="text-primary" />
                  <span>{countdown}</span>
                </span>
              ) : null}
            </div>
            <AuthField
              label="Please reply by (optional)"
              name="rsvpBy"
              type="date"
              readOnly={saving}
              hint="Shown on guests' invitations. Guests can still reply or change their answer after it."
              value={values.rsvpBy}
              onChange={(e) => update("rsvpBy", e.target.value)}
              error={errors.rsvpBy}
            />
            <AuthField
              label="City"
              name="city"
              autoComplete="address-level2"
              placeholder="e.g. Dehradun, Uttarakhand"
              readOnly={saving}
              value={values.city}
              onChange={(e) => update("city", e.target.value)}
              error={errors.city}
              maxLength={200}
            />
          </Section>

          <hr className="border-border" />

          <Section title="Personal touch">
            <AuthField
              label="Wedding title"
              name="title"
              autoComplete="off"
              placeholder={defaultWeddingTitle(values.brideName, values.groomName)}
              readOnly={saving}
              hint="Shown on your dashboard and wedding website."
              value={values.title}
              onChange={(e) => update("title", e.target.value)}
              error={errors.title}
              maxLength={TITLE_MAX}
            />
            <TextAreaField
              label="A short note"
              name="description"
              rows={3}
              placeholder="A warm welcome note for family..."
              counter={`${values.description.length} / ${DESCRIPTION_MAX}`}
              readOnly={saving}
              value={values.description}
              onChange={(e) => update("description", e.target.value)}
              error={errors.description}
              maxLength={DESCRIPTION_MAX}
            />
            <div className="flex min-h-14 w-full items-center gap-2 rounded-xl border border-dashed border-control-border bg-subtle px-4 py-2 text-sm text-fg-secondary">
              <Icon name="photo" size={20} />
              <span>Cover photo: coming soon</span>
            </div>
          </Section>

          <div className="flex flex-col gap-1 rounded-xl border border-border bg-subtle p-4">
            <p className="flex items-start gap-1 text-sm font-medium break-all">
              <Icon name="globe" size={18} className="shrink-0 text-primary" />
              <span>Wedding website address: {websiteAddress}</span>
            </p>
            <p className="text-xs text-fg-secondary">
              This stays the same even if you change names or date.
            </p>
          </div>
        </div>

        {/* Mobile: sticky bar at the bottom of the screen. Desktop: a row in the card. */}
        <div className="sticky bottom-0 z-10 -mx-4 mt-4 flex flex-col gap-1 border-t border-border bg-surface px-4 py-3 lg:static lg:mx-0 lg:mt-6 lg:flex-row lg:items-center lg:justify-end lg:gap-4 lg:bg-transparent lg:px-0 lg:pt-3 lg:pb-0">
          {dirty && !saving ? (
            <p className="inline-flex items-center justify-center gap-1 text-xs font-medium text-progress-fg lg:mr-auto">
              <Icon name="editNote" size={16} />
              <span>You have unsaved changes</span>
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2 lg:flex">
            <button
              type="button"
              onClick={() => leave(AFTER_AUTH_HREF)}
              disabled={saving}
              className={cn(
                secondaryClass,
                "lg:w-auto lg:px-6 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-fg-secondary",
              )}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!dirty && !saving}
              aria-disabled={saving || undefined}
              className={cn(
                primaryClass,
                "lg:w-auto lg:px-6 disabled:cursor-not-allowed disabled:bg-primary-tint disabled:text-fg-secondary",
              )}
            >
              {saving ? (
                <>
                  <Spinner size="sm" label={null} />
                  <span>Saving…</span>
                </>
              ) : (
                "Save changes"
              )}
            </button>
          </div>
        </div>
      </form>

      {leaveTo ? (
        <DiscardDialog
          onKeepEditing={() => setLeaveTo(null)}
          onDiscard={() => {
            const href = leaveTo;
            setLeaveTo(null);
            setValues(saved);
            router.push(href);
          }}
        />
      ) : null}
    </SettingsShell>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 font-heading text-xl font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}
