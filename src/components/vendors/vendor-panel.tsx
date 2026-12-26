"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { AuthField } from "@/components/auth/auth-field";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { paiseToRupeeText, parseRupeesToPaise } from "@/components/expenses/expense-format";
import { Select } from "@/components/forms/choice-fields";
import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { TextAreaField } from "@/components/onboarding/text-area-field";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { formatInrFromPaise } from "@/lib/format/inr";
import {
  EMAIL_INVALID,
  NAME_REQUIRED,
  VENDOR_NOTES_MAX,
  type DiscoveryResult,
  type VendorCategory,
  type VendorEventOption,
  type VendorView,
} from "@/modules/vendors/schemas";

import { VENDOR_CATEGORY_OPTIONS, ratingText } from "./vendor-format";

export type VendorPanelOutcome =
  | { kind: "saved"; vendor: VendorView; created: boolean; placeId?: string }
  | { kind: "signed-out" }
  | { kind: "gone"; vendorId?: string }
  | { kind: "already-added"; placeId: string };

type Values = {
  name: string;
  category: "" | VendorCategory;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  website: string;
  agreed: string;
  eventIds: string[];
  notes: string;
};
type Field = keyof Values;
type Errors = Partial<Record<Field, string>>;

const EMPTY: Values = {
  name: "",
  category: "",
  contactPerson: "",
  phone: "",
  email: "",
  address: "",
  website: "",
  agreed: "",
  eventIds: [],
  notes: "",
};

function valuesOf(vendor?: VendorView, place?: DiscoveryResult, category?: VendorCategory): Values {
  if (vendor) {
    return {
      name: vendor.name,
      category: vendor.category,
      contactPerson: vendor.contactPerson ?? "",
      phone: vendor.phone ?? "",
      email: vendor.email ?? "",
      address: vendor.address ?? "",
      website: vendor.website ?? "",
      agreed:
        vendor.totalAgreedCostPaise != null ? paiseToRupeeText(vendor.totalAgreedCostPaise) : "",
      eventIds: vendor.events.map((e) => e.id),
      notes: vendor.notes ?? "",
    };
  }
  if (place) {
    return {
      ...EMPTY,
      name: place.name.slice(0, 120),
      category: category ?? "",
      phone: place.phone ?? "",
      address: place.address ?? "",
      website: place.website ?? "",
    };
  }
  return EMPTY;
}

function validate(values: Values): Errors {
  const errors: Errors = {};
  if (!values.name.trim()) errors.name = NAME_REQUIRED;
  if (!values.category) errors.category = "Choose a category";
  if (values.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = EMAIL_INVALID;
  }
  if (values.phone.trim() && !/^\+?[0-9 ()-]{6,20}$/.test(values.phone.trim())) {
    errors.phone = "Enter a valid phone number";
  }
  if (values.agreed.trim() && values.agreed.replace(/[₹,\s]/g, "") !== "0") {
    if (parseRupeesToPaise(values.agreed) === null) errors.agreed = "Enter a valid amount";
  }
  return errors;
}

const FIELD_OF: Record<string, Field> = {
  name: "name",
  category: "category",
  contactPerson: "contactPerson",
  phone: "phone",
  email: "email",
  address: "address",
  website: "website",
  totalAgreedCostPaise: "agreed",
  eventIds: "eventIds",
  notes: "notes",
};

const agreedPaise = (text: string): number | null => {
  const cleaned = text.replace(/[₹,\s]/g, "");
  if (!cleaned) return null;
  if (/^0+(\.0*)?$/.test(cleaned)) return 0;
  return parseRupeesToPaise(text);
};

/**
 * Add / Edit vendor (Stitch "Vendors — Add/Edit Drawer", "Pre-filled from
 * Google"): a right-hand drawer on desktop, full screen on phones.
 */
export function VendorPanel({
  vendor,
  place,
  placeCategory,
  events,
  onClose,
  onDone,
  onArchive,
}: {
  vendor?: VendorView;
  /** A Google result being added. */
  place?: DiscoveryResult;
  placeCategory?: VendorCategory;
  events: VendorEventOption[];
  onClose: () => void;
  onDone: (outcome: VendorPanelOutcome) => void;
  onArchive?: (vendor: VendorView) => void;
}) {
  const mode = vendor ? "edit" : place ? "place" : "add";
  const [initial] = useState(() => valuesOf(vendor, place, placeCategory));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [conflict, setConflict] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const dirty = (Object.keys(initial) as Field[]).some(
    (key) => JSON.stringify(initial[key]) !== JSON.stringify(values[key]),
  );
  const agreed = agreedPaise(values.agreed);
  // Links to events archived since stay, labelled.
  const archivedEvents = (vendor?.events ?? []).filter(
    (e) => !events.some((c) => c.id === e.id) && values.eventIds.includes(e.id),
  );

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

  function set<K extends Field>(key: K, value: Values[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function toggleEvent(id: string) {
    set(
      "eventIds",
      values.eventIds.includes(id)
        ? values.eventIds.filter((e) => e !== id)
        : [...values.eventIds, id],
    );
  }

  function requestClose() {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  function payload(): Record<string, unknown> {
    const full: Record<string, unknown> = {
      name: values.name.trim(),
      category: values.category,
      contactPerson: values.contactPerson.trim(),
      phone: values.phone.trim(),
      email: values.email.trim(),
      address: values.address.trim(),
      website: values.website.trim(),
      totalAgreedCostPaise: agreed,
      eventIds: values.eventIds,
      notes: values.notes.trim(),
    };
    if (mode === "add") {
      // Leave empty fields out of a new vendor.
      return Object.fromEntries(Object.entries(full).filter(([, v]) => v !== "" && v !== null));
    }
    if (mode === "place") return { googlePlaceId: place!.googlePlaceId, ...full };
    const changed: Record<string, unknown> = { version: vendor!.version };
    const keys: [Field, string][] = [
      ["name", "name"],
      ["category", "category"],
      ["contactPerson", "contactPerson"],
      ["phone", "phone"],
      ["email", "email"],
      ["address", "address"],
      ["website", "website"],
      ["agreed", "totalAgreedCostPaise"],
      ["eventIds", "eventIds"],
      ["notes", "notes"],
    ];
    for (const [field, key] of keys) {
      if (JSON.stringify(initial[field]) !== JSON.stringify(values[field]))
        changed[key] = full[key];
    }
    return changed;
  }

  async function save() {
    if (saving) return;
    const found = validate(values);
    if (Object.keys(found).length) {
      setErrors(found);
      if (found.name) nameRef.current?.focus();
      return;
    }
    if (mode === "edit" && !dirty) return onClose();
    setFailure(null);
    setConflict(false);
    setSaving(true);
    const outcome =
      mode === "edit"
        ? await submitAuth<VendorView>(`/api/vendors/${vendor!.id}`, payload(), fetch, "PATCH")
        : await submitAuth<VendorView>(
            mode === "place" ? "/api/vendors/from-place" : "/api/vendors",
            payload(),
          );
    setSaving(false);
    if (outcome.ok) {
      return onDone({
        kind: "saved",
        vendor: outcome.data,
        created: mode !== "edit",
        placeId: place?.googlePlaceId,
      });
    }
    if (outcome.kind === "fields") {
      const next: Errors = {};
      for (const [key, message] of Object.entries(outcome.fieldErrors)) {
        const field = FIELD_OF[key];
        if (field) next[field] = message;
      }
      if (Object.keys(next).length) return setErrors(next);
      return setFailure({ kind: "server" });
    }
    if (outcome.kind === "invalid-credentials") return onDone({ kind: "signed-out" });
    if (outcome.kind === "not-found") return onDone({ kind: "gone", vendorId: vendor?.id });
    if (outcome.kind === "conflict" && outcome.code === "VENDOR_ALREADY_ADDED" && place) {
      return onDone({ kind: "already-added", placeId: place.googlePlaceId });
    }
    if (outcome.kind === "conflict" && outcome.code === "CONFLICT") return setConflict(true);
    setFailure(outcome.kind === "conflict" ? { kind: "server" } : outcome);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  const title =
    mode === "edit" ? "Edit vendor" : mode === "place" ? "Add to my vendors" : "Add vendor";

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
        aria-labelledby="vendor-panel-title"
        onKeyDown={(event) => {
          if (confirmDiscard) return;
          if (event.key === "Escape") {
            event.preventDefault();
            requestClose();
          } else if (event.key === "Tab") {
            const focusable = Array.from(
              dialogRef.current?.querySelectorAll<HTMLElement>(
                "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled)",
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
            <h2 id="vendor-panel-title" className="font-heading text-2xl font-semibold">
              {title}
            </h2>
            <p className="truncate text-sm text-fg-secondary">
              {vendor ? vendor.name : "Contacts and what you've agreed, in one place"}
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
          <fieldset disabled={saving} className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
              {place ? (
                <div className="flex items-start gap-3 rounded-lg border border-border bg-subtle/60 p-3 text-sm">
                  <Icon name="explore" size={20} className="mt-0.5 shrink-0 text-primary" />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-fg-secondary">From Google</span>
                    <span className="block truncate font-medium">{place.name}</span>
                    {place.rating != null ? (
                      <span className="flex items-center gap-1 text-xs text-fg-secondary">
                        <Icon name="star" size={14} className="text-primary" />
                        {ratingText(place.rating, place.ratingCount)}
                      </span>
                    ) : null}
                  </span>
                </div>
              ) : null}

              {conflict ? (
                <div role="alert" className="rounded-lg bg-error-bg p-4 text-sm text-error-fg">
                  <strong className="font-semibold">Someone else changed this vendor.</strong> Close
                  this panel to see the latest version, then make your change again.
                </div>
              ) : failure ? (
                <FailureBanner
                  failure={failure}
                  onDismiss={() => setFailure(null)}
                  onRetry={() => void save()}
                />
              ) : null}

              <AuthField
                ref={nameRef}
                label="Vendor name"
                value={values.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="e.g. Lens & Light Studio"
                error={errors.name}
                maxLength={140}
              />

              <Select
                label="Category"
                value={values.category}
                onChange={(value) => set("category", value as VendorCategory)}
                error={errors.category}
              >
                <option value="">Choose a category</option>
                {VENDOR_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>

              <AuthField
                label="Contact person (optional)"
                value={values.contactPerson}
                onChange={(e) => set("contactPerson", e.target.value)}
                error={errors.contactPerson}
                maxLength={140}
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <AuthField
                  label="Phone (optional)"
                  type="tel"
                  inputMode="tel"
                  value={values.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  placeholder="+91 98765 43210"
                  error={errors.phone}
                  maxLength={30}
                />
                <AuthField
                  label="Email (optional)"
                  type="email"
                  value={values.email}
                  onChange={(e) => set("email", e.target.value)}
                  error={errors.email}
                  maxLength={254}
                />
              </div>
              <AuthField
                label="Address (optional)"
                value={values.address}
                onChange={(e) => set("address", e.target.value)}
                error={errors.address}
                maxLength={300}
              />
              <AuthField
                label="Website (optional)"
                value={values.website}
                onChange={(e) => set("website", e.target.value)}
                placeholder="e.g. lensandlight.in"
                error={errors.website}
                maxLength={300}
              />

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="vendor-agreed"
                  className="text-xs font-medium tracking-[0.2px] text-fg-secondary"
                >
                  Total agreed cost (optional)
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-fg-secondary"
                  >
                    ₹
                  </span>
                  <input
                    id="vendor-agreed"
                    inputMode="decimal"
                    autoComplete="off"
                    value={values.agreed}
                    onChange={(e) => set("agreed", e.target.value)}
                    placeholder="0"
                    aria-invalid={errors.agreed ? true : undefined}
                    aria-describedby="vendor-agreed-help"
                    className={cn(
                      "min-h-tap w-full rounded-lg border bg-surface pr-4 pl-9 text-base text-fg tabular-nums sm:text-sm",
                      "focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none",
                      errors.agreed ? "border-error-fg" : "border-control-border",
                    )}
                  />
                </div>
                <p
                  id="vendor-agreed-help"
                  className={cn(
                    "text-xs",
                    errors.agreed ? "font-medium text-error-fg" : "text-fg-secondary",
                  )}
                >
                  {errors.agreed ??
                    (agreed
                      ? `${formatInrFromPaise(agreed)} · what you've agreed to pay in total. Not a payment.`
                      : "What you've agreed to pay in total. Not a payment.")}
                </p>
              </div>

              {events.length || archivedEvents.length ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 text-xs font-medium tracking-[0.2px] text-fg-secondary">
                    Related events (optional)
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {[...events, ...archivedEvents].map((event) => {
                      const on = values.eventIds.includes(event.id);
                      const archived = !events.some((e) => e.id === event.id);
                      return (
                        <button
                          key={event.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleEvent(event.id)}
                          className={cn(
                            "inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm transition-colors",
                            on
                              ? "border-primary bg-primary-tint font-medium text-fg"
                              : "border-control-border text-fg-secondary hover:text-fg",
                          )}
                        >
                          {on ? <Icon name="tick" size={16} className="text-primary" /> : null}
                          {archived ? `${event.name} (archived)` : event.name}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ) : null}

              <TextAreaField
                label="Notes (optional)"
                rows={3}
                value={values.notes}
                onChange={(e) => set("notes", e.target.value)}
                placeholder="e.g. Drone included; 50% advance on booking."
                error={errors.notes}
                counter={`${values.notes.length} / ${VENDOR_NOTES_MAX}`}
              />
            </div>

            <div className="flex items-center gap-3 border-t border-border bg-surface px-5 py-4">
              {vendor && onArchive && !vendor.archivedAt ? (
                <button
                  type="button"
                  onClick={() => onArchive(vendor)}
                  className="mr-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-sm font-medium text-fg-secondary hover:bg-subtle hover:text-fg"
                >
                  <Icon name="archive" size={20} />
                  <span className="sr-only sm:not-sr-only">Archive</span>
                </button>
              ) : null}
              <div className="flex flex-1 gap-3 lg:flex-none">
                <button
                  type="button"
                  onClick={requestClose}
                  className={cn(secondaryClass, "whitespace-nowrap lg:w-auto lg:px-6")}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={cn(primaryClass, "whitespace-nowrap lg:w-auto lg:px-6")}
                  aria-disabled={saving}
                >
                  {saving ? <Spinner size="sm" label={null} /> : null}
                  {saving ? "Saving…" : mode === "edit" ? "Save changes" : "Save vendor"}
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      </div>

      {confirmDiscard ? (
        <ConfirmDialog
          title={mode === "edit" ? "Discard your changes?" : "Discard this vendor?"}
          body={
            mode === "edit"
              ? "Your edits to this vendor won't be saved."
              : "If you close now, this vendor won't be saved."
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
