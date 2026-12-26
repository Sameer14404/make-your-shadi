"use client";

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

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
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  TASK_DESCRIPTION_MAX,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskEventOption,
  type TaskMemberOption,
  type TaskView,
} from "@/modules/tasks/schemas";

import {
  type TaskFormErrors,
  type TaskFormField,
  type TaskFormValues,
  createPayload,
  formErrorsFromServer,
  formFromTask,
  isDirty,
  patchPayload,
  validateTaskForm,
} from "./task-form";
import { PRIORITY_DOT, addDays, dayMonth, eventDay } from "./task-format";

export type TaskPanelOutcome =
  | { kind: "saved"; task: TaskView; created: boolean }
  | { kind: "signed-out" }
  | { kind: "gone"; taskId?: string };

/**
 * Add / Edit task (Stitch "Tasks — Add / Edit Task Panel"): a right-hand
 * panel on desktop, full screen with a sticky footer on phones.
 */
export function TaskPanel({
  task,
  initial: startValues,
  members,
  events,
  myMembershipId,
  timeZone,
  today,
  weddingDate,
  onClose,
  onDone,
  onDelete,
}: {
  /** The task being edited; absent when adding. */
  task?: TaskView;
  initial: TaskFormValues;
  members: TaskMemberOption[];
  events: TaskEventOption[];
  myMembershipId: string;
  timeZone: string;
  today: string;
  weddingDate: string;
  onClose: () => void;
  onDone: (outcome: TaskPanelOutcome) => void;
  onDelete?: (task: TaskView) => void;
}) {
  const mode = task ? "edit" : "add";
  const [initial, setInitial] = useState(startValues);
  const [current, setCurrent] = useState(task);
  const [values, setValues] = useState(startValues);
  const [errors, setErrors] = useState<TaskFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [conflict, setConflict] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const dirty = isDirty(initial, values);
  const linkedEvent = current?.event ?? null;
  // A kept link to an archived event still shows, labelled (DECISIONS #32).
  const archivedLink =
    linkedEvent && linkedEvent.archivedAt && values.eventId === linkedEvent.id ? linkedEvent : null;
  // Likewise a member who has left: the form shows "Unassigned" for them.
  const afterWedding = values.dueDate && values.dueDate > weddingDate;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    titleRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  function set<K extends TaskFormField>(key: K, value: TaskFormValues[K]) {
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
    const found = validateTaskForm(values);
    if (Object.keys(found).length) {
      setErrors(found);
      titleRef.current?.focus();
      return;
    }
    if (mode === "edit" && !dirty) return onClose();

    setFailure(null);
    setConflict(false);
    setSaving(true);
    const outcome = current
      ? await submitAuth<TaskView>(
          `/api/tasks/${current.id}`,
          { ...patchPayload(initial, values, timeZone), version: current.version },
          fetch,
          "PATCH",
        )
      : await submitAuth<TaskView>("/api/tasks", createPayload(values, timeZone));
    setSaving(false);

    if (outcome.ok) return onDone({ kind: "saved", task: outcome.data, created: !current });
    if (outcome.kind === "fields") return setErrors(formErrorsFromServer(outcome.fieldErrors));
    if (outcome.kind === "invalid-credentials") return onDone({ kind: "signed-out" });
    if (outcome.kind === "not-found") return onDone({ kind: "gone", taskId: current?.id });
    if (outcome.kind === "conflict" && outcome.code === "CONFLICT") return setConflict(true);
    setFailure(outcome.kind === "conflict" ? { kind: "server" } : outcome);
  }

  /** "Reload latest version": the other person's save wins; re-apply yours (DECISIONS #33). */
  async function reload() {
    if (!current) return;
    setReloading(true);
    const response = await fetch(`/api/tasks/${current.id}`, { cache: "no-store" }).catch(
      () => null,
    );
    setReloading(false);
    if (response?.status === 404) return onDone({ kind: "gone", taskId: current.id });
    if (response?.status === 401) return onDone({ kind: "signed-out" });
    if (!response?.ok)
      return setFailure({ kind: navigator.onLine === false ? "offline" : "server" });
    const { data } = (await response.json()) as { data: TaskView };
    const fresh = formFromTask(data, timeZone);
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

  const quickDates = [
    { label: "Today", date: today },
    { label: "Tomorrow", date: addDays(today, 1) },
    { label: "Next week", date: addDays(today, 7) },
    ...(addDays(weddingDate, -1) >= today
      ? [
          {
            label: `Before the wedding (${dayMonth(addDays(weddingDate, -1))})`,
            date: addDays(weddingDate, -1),
          },
        ]
      : []),
  ];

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
        aria-labelledby="task-panel-title"
        onKeyDown={(event) => {
          if (confirmDiscard) return;
          if (event.key === "Escape") {
            event.preventDefault();
            requestClose();
          } else if (event.key === "Tab") {
            const focusable = Array.from(
              dialogRef.current?.querySelectorAll<HTMLElement>(
                "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]",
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
            <h2 id="task-panel-title" className="font-heading text-2xl font-semibold">
              {mode === "add" ? "Add task" : "Edit task"}
            </h2>
            {current ? <p className="truncate text-sm text-fg-secondary">{current.title}</p> : null}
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
                      <strong className="font-semibold">Someone else updated this task.</strong>{" "}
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
              ) : null}

              <AuthField
                ref={titleRef}
                label="Task"
                value={values.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="e.g. Book mehendi artist"
                error={errors.title}
                maxLength={220}
              />

              <TextAreaField
                label="Description (optional)"
                rows={3}
                value={values.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Details, phone numbers, links…"
                error={errors.description}
                counter={`${values.description.length} / ${TASK_DESCRIPTION_MAX}`}
              />

              <Select
                label="Event"
                value={values.eventId}
                onChange={(value) => set("eventId", value)}
                error={errors.eventId}
                note={archivedLink ? "This event was archived." : undefined}
              >
                <option value="">General (no event)</option>
                {archivedLink ? (
                  <option value={archivedLink.id}>{`${archivedLink.name} (archived)`}</option>
                ) : null}
                {events.map((event) => (
                  <option key={event.id} value={event.id}>
                    {`${event.name} · ${eventDay(event.startsAt, timeZone)}`}
                  </option>
                ))}
              </Select>

              <Select
                label="Assign to"
                value={values.assignee}
                onChange={(value) => set("assignee", value)}
                error={errors.assignee}
                action={
                  values.assignee !== myMembershipId ? (
                    <button
                      type="button"
                      onClick={() => set("assignee", myMembershipId)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Assign to me
                    </button>
                  ) : null
                }
              >
                <option value="">Unassigned</option>
                {members.map((member) => (
                  <option key={member.membershipId} value={member.membershipId}>
                    {`${member.name} · ${member.role === "ADMIN" ? "Admin" : "Manager"}`}
                  </option>
                ))}
              </Select>

              <div className="flex flex-col gap-2">
                <AuthField
                  label="Due date (optional)"
                  type="date"
                  value={values.dueDate}
                  onChange={(e) => set("dueDate", e.target.value)}
                  error={errors.dueDate}
                />
                <div className="flex flex-wrap gap-2" role="group" aria-label="Quick due dates">
                  {quickDates.map((quick) => (
                    <button
                      key={quick.label}
                      type="button"
                      aria-pressed={values.dueDate === quick.date}
                      onClick={() => set("dueDate", quick.date)}
                      className={cn(
                        "inline-flex min-h-9 items-center rounded-full border px-3 text-xs transition-colors",
                        values.dueDate === quick.date
                          ? "border-primary bg-primary-tint text-fg"
                          : "border-border text-fg-secondary hover:text-fg",
                      )}
                    >
                      {quick.label}
                    </button>
                  ))}
                  {values.dueDate ? (
                    <button
                      type="button"
                      onClick={() => set("dueDate", "")}
                      className="inline-flex min-h-9 items-center px-2 text-xs text-fg-secondary underline hover:text-fg"
                    >
                      Clear date
                    </button>
                  ) : null}
                </div>
                {afterWedding ? (
                  <Note>{`This due date is after your wedding day (${dayMonth(weddingDate)}). That's fine for post-wedding tasks like thank-you notes.`}</Note>
                ) : null}
              </div>

              <Segmented
                label="Priority"
                options={TASK_PRIORITIES.map((p) => ({
                  value: p,
                  label: PRIORITY_LABELS[p],
                  dot: PRIORITY_DOT[p],
                }))}
                value={values.priority}
                onChange={(value) => set("priority", value)}
              />
              <Segmented
                label="Status"
                options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
                value={values.status}
                onChange={(value) => set("status", value)}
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
                  <span className="hidden sm:inline">Delete task</span>
                  <span className="sm:hidden">Delete</span>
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
                  {saving ? "Saving…" : mode === "add" ? "Save task" : "Save changes"}
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      </div>

      {confirmDiscard ? (
        <ConfirmDialog
          title={mode === "add" ? "Discard this task?" : "Discard your changes?"}
          body={
            mode === "add"
              ? "You've started a new task. If you close now, it won't be saved."
              : "Your edits to this task won't be saved."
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

function Select({
  label,
  value,
  onChange,
  error,
  note,
  action,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium tracking-[0.2px] text-fg-secondary">
          {label}
        </label>
        {action}
      </div>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "min-h-tap w-full appearance-none rounded-lg border bg-surface pr-10 pl-4 text-base text-fg sm:text-sm",
            "focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none",
            error ? "border-error-fg" : "border-control-border",
          )}
        >
          {children}
        </select>
        <Icon
          name="expand"
          size={20}
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-fg-secondary"
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1 text-xs font-medium text-error-fg">
          <Icon name="error" size={16} className="shrink-0" />
          {error}
        </p>
      ) : null}
      {note ? <Note>{note}</Note> : null}
    </div>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; dot?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-xs font-medium tracking-[0.2px] text-fg-secondary">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-3 gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm transition-colors",
                selected
                  ? "border-primary bg-primary-tint font-medium text-fg"
                  : "border-border bg-surface text-fg-secondary hover:text-fg",
              )}
            >
              {option.dot ? (
                <span aria-hidden="true" className={cn("size-2 rounded-full", option.dot)} />
              ) : null}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Note({ children }: { children: string }) {
  return (
    <p className="mt-1 flex items-start gap-1.5 rounded-lg bg-subtle px-3 py-2 text-xs text-fg-secondary">
      <Icon name="info" size={16} className="shrink-0 text-primary" />
      {children}
    </p>
  );
}
