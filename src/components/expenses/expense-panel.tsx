"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { AuthField } from "@/components/auth/auth-field";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Select } from "@/components/forms/choice-fields";
import { Icon } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { TextAreaField } from "@/components/onboarding/text-area-field";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { formatInrFromPaise } from "@/lib/format/inr";
import {
  AMOUNT_REQUIRED,
  EXPENSE_NOTES_MAX,
  EXPENSE_TITLE_MAX,
  TITLE_REQUIRED,
  type ExpenseCategory,
  type ExpenseEventOption,
  type ExpenseVendorOption,
  type ExpenseView,
} from "@/modules/expenses/schemas";

import {
  CATEGORY_ICONS,
  CATEGORY_OPTIONS,
  addDays,
  paiseToRupeeText,
  parseRupeesToPaise,
} from "./expense-format";

export type ExpensePanelOutcome =
  | { kind: "saved"; expense: ExpenseView; created: boolean }
  | { kind: "signed-out" }
  | { kind: "gone"; expenseId?: string };

type Values = {
  title: string;
  amount: string;
  expenseDate: string;
  category: "" | ExpenseCategory;
  eventId: string;
  vendorId: string;
  notes: string;
};
type Field = keyof Values;
type Errors = Partial<Record<Field, string>>;

const valuesOf = (expense: ExpenseView | undefined, today: string): Values =>
  expense
    ? {
        title: expense.title,
        amount: paiseToRupeeText(expense.amountPaise),
        expenseDate: expense.expenseDate,
        category: expense.category,
        eventId: expense.event?.id ?? "",
        vendorId: expense.vendor?.id ?? "",
        notes: expense.notes ?? "",
      }
    : {
        title: "",
        amount: "",
        expenseDate: today,
        category: "",
        eventId: "",
        vendorId: "",
        notes: "",
      };

function validate(values: Values): Errors {
  const errors: Errors = {};
  if (!values.title.trim()) errors.title = TITLE_REQUIRED;
  if (parseRupeesToPaise(values.amount) === null) errors.amount = AMOUNT_REQUIRED;
  if (!values.expenseDate) errors.expenseDate = "Choose a date";
  if (!values.category) errors.category = "Choose a category";
  return errors;
}

/** Server field names to form fields. */
const FIELD_OF: Record<string, Field> = {
  title: "title",
  amountPaise: "amount",
  expenseDate: "expenseDate",
  category: "category",
  eventId: "eventId",
  vendorId: "vendorId",
  notes: "notes",
};

/**
 * Add / Edit expense (Stitch "Expenses — Add/Edit Drawer" and "Sheet"): a
 * right-hand drawer on desktop, full screen on phones.
 */
export function ExpensePanel({
  expense,
  events,
  vendors,
  timeZone,
  today,
  onClose,
  onDone,
  onDelete,
}: {
  expense?: ExpenseView;
  events: ExpenseEventOption[];
  vendors: ExpenseVendorOption[];
  timeZone: string;
  today: string;
  onClose: () => void;
  onDone: (outcome: ExpensePanelOutcome) => void;
  onDelete?: (expense: ExpenseView) => void;
}) {
  const mode = expense ? "edit" : "add";
  const [initial] = useState(() => valuesOf(expense, today));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [conflict, setConflict] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const dirty = (Object.keys(initial) as Field[]).some((key) => initial[key] !== values[key]);
  const paise = parseRupeesToPaise(values.amount);
  // A kept link to an event archived since still shows, labelled.
  const linked = expense?.event ?? null;
  const archivedLink =
    linked && !events.some((e) => e.id === linked.id) && values.eventId === linked.id
      ? linked
      : null;

  const linkedVendor = expense?.vendor ?? null;
  const archivedVendor =
    linkedVendor &&
    !vendors.some((v) => v.id === linkedVendor.id) &&
    values.vendorId === linkedVendor.id
      ? linkedVendor
      : null;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    amountRef.current?.focus();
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

  function requestClose() {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  function payload() {
    const full = {
      title: values.title.trim(),
      amountPaise: paise!,
      expenseDate: values.expenseDate,
      category: values.category as ExpenseCategory,
      eventId: values.eventId || null,
      vendorId: values.vendorId || null,
      notes: values.notes.trim(),
    };
    if (!expense) {
      const { notes, eventId, vendorId, ...rest } = full;
      return {
        ...rest,
        ...(eventId ? { eventId } : {}),
        ...(vendorId ? { vendorId } : {}),
        ...(notes ? { notes } : {}),
      };
    }
    // Only what changed, with the version the form loaded.
    const changed: Record<string, unknown> = { version: expense.version };
    if (full.title !== initial.title) changed.title = full.title;
    if (values.amount !== initial.amount) changed.amountPaise = full.amountPaise;
    if (full.expenseDate !== initial.expenseDate) changed.expenseDate = full.expenseDate;
    if (full.category !== initial.category) changed.category = full.category;
    if (values.eventId !== initial.eventId) changed.eventId = full.eventId;
    if (values.vendorId !== initial.vendorId) changed.vendorId = full.vendorId;
    if (full.notes !== initial.notes.trim()) changed.notes = full.notes;
    return changed;
  }

  async function save() {
    if (saving) return;
    const found = validate(values);
    if (Object.keys(found).length) {
      setErrors(found);
      (found.amount ? amountRef : titleRef).current?.focus();
      return;
    }
    if (mode === "edit" && !dirty) return onClose();
    setFailure(null);
    setConflict(false);
    setSaving(true);
    const outcome = expense
      ? await submitAuth<ExpenseView>(`/api/expenses/${expense.id}`, payload(), fetch, "PATCH")
      : await submitAuth<ExpenseView>("/api/expenses", payload());
    setSaving(false);
    if (outcome.ok) return onDone({ kind: "saved", expense: outcome.data, created: !expense });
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
    if (outcome.kind === "not-found") return onDone({ kind: "gone", expenseId: expense?.id });
    if (outcome.kind === "conflict" && outcome.code === "CONFLICT") return setConflict(true);
    setFailure(outcome.kind === "conflict" ? { kind: "server" } : outcome);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  const quickDates = [
    { label: "Today", date: today },
    { label: "Yesterday", date: addDays(today, -1) },
  ];
  const eventDay = (startsAt: string) =>
    new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone }).format(
      new Date(startsAt),
    );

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
        aria-labelledby="expense-panel-title"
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
            <h2 id="expense-panel-title" className="font-heading text-2xl font-semibold">
              {mode === "add" ? "Add expense" : "Edit expense"}
            </h2>
            <p className="truncate text-sm text-fg-secondary">
              {expense ? expense.title : "Log a payment or deposit in ₹"}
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
              {conflict ? (
                <div role="alert" className="rounded-lg bg-error-bg p-4 text-sm text-error-fg">
                  <strong className="font-semibold">Someone else changed this expense.</strong>{" "}
                  Close this panel to see the latest version, then make your change again.
                </div>
              ) : failure ? (
                <FailureBanner
                  failure={failure}
                  onDismiss={() => setFailure(null)}
                  onRetry={() => void save()}
                />
              ) : null}

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="expense-amount"
                  className="text-xs font-medium tracking-[0.2px] text-fg-secondary"
                >
                  Amount
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-heading text-xl text-fg-secondary"
                  >
                    ₹
                  </span>
                  <input
                    ref={amountRef}
                    id="expense-amount"
                    inputMode="decimal"
                    autoComplete="off"
                    value={values.amount}
                    onChange={(e) => set("amount", e.target.value)}
                    placeholder="0"
                    aria-invalid={errors.amount ? true : undefined}
                    aria-describedby="expense-amount-help"
                    className={cn(
                      "min-h-14 w-full rounded-lg border bg-surface pr-4 pl-10 font-heading text-2xl text-fg tabular-nums",
                      "placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none",
                      errors.amount ? "border-error-fg" : "border-control-border",
                    )}
                  />
                </div>
                <p
                  id="expense-amount-help"
                  aria-live="polite"
                  className={cn(
                    "flex items-start gap-1 text-xs",
                    errors.amount ? "font-medium text-error-fg" : "text-fg-secondary",
                  )}
                >
                  {errors.amount ? <Icon name="error" size={16} className="shrink-0" /> : null}
                  {errors.amount ??
                    (paise !== null
                      ? formatInrFromPaise(paise)
                      : "In Indian rupees, up to 2 decimal places")}
                </p>
              </div>

              <AuthField
                ref={titleRef}
                label="What was it for?"
                value={values.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="e.g. Photographer advance"
                error={errors.title}
                maxLength={EXPENSE_TITLE_MAX + 20}
              />

              <div className="flex flex-col gap-2">
                <AuthField
                  label="Date"
                  type="date"
                  value={values.expenseDate}
                  onChange={(e) => set("expenseDate", e.target.value)}
                  error={errors.expenseDate}
                />
                <div className="flex flex-wrap gap-2" role="group" aria-label="Quick dates">
                  {quickDates.map((quick) => (
                    <button
                      key={quick.label}
                      type="button"
                      aria-pressed={values.expenseDate === quick.date}
                      onClick={() => set("expenseDate", quick.date)}
                      className={cn(
                        "inline-flex min-h-9 items-center rounded-full border px-3 text-xs transition-colors",
                        values.expenseDate === quick.date
                          ? "border-primary bg-primary-tint text-fg"
                          : "border-border text-fg-secondary hover:text-fg",
                      )}
                    >
                      {quick.label}
                    </button>
                  ))}
                </div>
              </div>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-xs font-medium tracking-[0.2px] text-fg-secondary">
                  Category
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CATEGORY_OPTIONS.map((option) => {
                    const on = values.category === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set("category", option.value)}
                        className={cn(
                          "flex min-h-11 items-center gap-2 rounded-lg border px-3 text-left text-sm transition-colors",
                          on
                            ? "border-primary bg-primary-tint font-medium text-fg"
                            : errors.category
                              ? "border-error-fg text-fg"
                              : "border-control-border text-fg hover:bg-subtle",
                        )}
                      >
                        <Icon
                          name={on ? "tick" : CATEGORY_ICONS[option.value]}
                          size={18}
                          className={on ? "text-primary" : "text-fg-secondary"}
                        />
                        <span className="truncate">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
                {errors.category ? (
                  <p className="flex items-start gap-1 text-xs font-medium text-error-fg">
                    <Icon name="error" size={16} className="shrink-0" />
                    {errors.category}
                  </p>
                ) : null}
              </fieldset>

              <Select
                label="Event (optional)"
                value={values.eventId}
                onChange={(value) => set("eventId", value)}
                error={errors.eventId}
                note={archivedLink ? "This event was archived." : undefined}
              >
                <option value="">Not tied to a specific event</option>
                {archivedLink ? (
                  <option value={archivedLink.id}>{`${archivedLink.name} (archived)`}</option>
                ) : null}
                {events.map((event) => (
                  <option key={event.id} value={event.id}>
                    {`${event.name} · ${eventDay(event.startsAt)}`}
                  </option>
                ))}
              </Select>

              <Select
                label="Vendor (optional)"
                value={values.vendorId}
                onChange={(value) => set("vendorId", value)}
                error={errors.vendorId}
                note={archivedVendor ? "This vendor was archived." : undefined}
              >
                <option value="">No vendor</option>
                {archivedVendor ? (
                  <option value={archivedVendor.id}>{`${archivedVendor.name} (archived)`}</option>
                ) : null}
                {vendors.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.name}
                  </option>
                ))}
              </Select>

              <TextAreaField
                label="Notes (optional)"
                rows={3}
                value={values.notes}
                onChange={(e) => set("notes", e.target.value)}
                placeholder="e.g. 50% advance paid via UPI; balance due on the day."
                error={errors.notes}
                counter={`${values.notes.length} / ${EXPENSE_NOTES_MAX}`}
              />
            </div>

            <div className="flex items-center gap-3 border-t border-border bg-surface px-5 py-4">
              {expense && onDelete ? (
                <button
                  type="button"
                  onClick={() => onDelete(expense)}
                  className="mr-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-sm font-medium text-fg-secondary hover:bg-subtle hover:text-fg"
                >
                  <Icon name="delete" size={20} />
                  <span className="sr-only sm:not-sr-only">Delete</span>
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
                  {saving ? "Saving…" : mode === "add" ? "Save expense" : "Save changes"}
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      </div>

      {confirmDiscard ? (
        <ConfirmDialog
          title={mode === "add" ? "Discard this expense?" : "Discard your changes?"}
          body={
            mode === "add"
              ? "You've started a new expense. If you close now, it won't be saved."
              : "Your edits to this expense won't be saved."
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
