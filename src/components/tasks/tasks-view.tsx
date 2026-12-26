"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { loginHref } from "@/components/auth/auth-routes";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Icon } from "@/components/icons";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { cn } from "@/lib/cn";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskEventOption,
  type TaskMemberOption,
  type TaskStatus,
  type TaskView,
} from "@/modules/tasks/schemas";

import { type TaskFormValues, emptyTaskForm, formFromTask } from "./task-form";
import {
  NO_FILTERS,
  type TaskFilters,
  type TaskTab,
  activeFilterCount,
  eventDay,
  firstName,
  taskStats,
  visibleTasks,
} from "./task-format";
import { TaskPanel, type TaskPanelOutcome } from "./task-panel";
import { TASK_GRID, TaskRow } from "./task-row";

/** Starter titles for an empty list (Stitch "Tasks — Empty State"). */
const STARTERS = ["Book venue", "Book photographer", "Finalise guest list", "Book mehendi artist"];

type Panel = { task?: TaskView; initial: TaskFormValues } | null;
type Toast = { text: string; undo?: { task: TaskView; status: TaskStatus } } | null;

/**
 * The Tasks page (PRD 9.6; Stitch "Tasks — …"): All / My / Completed views,
 * search and filters in the browser, quick status changes with Undo.
 */
export function TasksView({
  initialTasks,
  members,
  events,
  myMembershipId,
  myName,
  timeZone,
  today,
  weddingDate,
  startWith,
}: {
  initialTasks: TaskView[];
  members: TaskMemberOption[];
  events: TaskEventOption[];
  myMembershipId: string;
  myName: string;
  timeZone: string;
  today: string;
  weddingDate: string;
  /** Open the add form for this event (from an event's page). */
  startWith?: { eventId: string };
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState(initialTasks);
  const [tab, setTab] = useState<TaskTab>("all");
  const [filters, setFilters] = useState<TaskFilters>(NO_FILTERS);
  const [query, setQuery] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>(() =>
    startWith && events.some((e) => e.id === startWith.eventId)
      ? { initial: emptyTaskForm({ eventId: startWith.eventId }) }
      : null,
  );
  const [deleting, setDeleting] = useState<TaskView | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [highlight, setHighlight] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const stats = taskStats(tasks, timeZone, today);
  const mineCount = tasks.filter((t) => t.assignee?.membershipId === myMembershipId).length;
  const shown = useMemo(
    () => visibleTasks(tasks, { tab, filters, query, myMembershipId }),
    [tasks, tab, filters, query, myMembershipId],
  );
  const filtering = activeFilterCount(filters) > 0 || query.trim() !== "";

  function showToast(next: Toast) {
    clearTimeout(toastTimer.current);
    setToast(next);
    if (next) toastTimer.current = setTimeout(() => setToast(null), 6000);
  }

  const replace = (task: TaskView) =>
    setTasks((list) => list.map((item) => (item.id === task.id ? task : item)));
  const drop = (id: string) => setTasks((list) => list.filter((item) => item.id !== id));
  const mark = (id: string, on: boolean) =>
    setBusy((set) => {
      const next = new Set(set);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  function handleLost(kind: "invalid-credentials" | "not-found", id: string) {
    if (kind === "invalid-credentials") return router.replace(loginHref("expired"));
    drop(id);
    showToast({ text: "That task no longer exists." });
  }

  async function changeStatus(task: TaskView, status: TaskStatus, undoable = true) {
    setFailure(null);
    mark(task.id, true);
    // Show the change at once; put it back if the save fails.
    replace({
      ...task,
      status,
      completedAt: status === "COMPLETED" ? new Date().toISOString() : null,
    });
    const outcome = await submitAuth<TaskView>(`/api/tasks/${task.id}`, { status }, fetch, "PATCH");
    mark(task.id, false);
    if (outcome.ok) {
      replace(outcome.data);
      showToast({
        text: status === "COMPLETED" ? "Marked as completed" : `Moved to ${STATUS_LABELS[status]}`,
        undo: undoable ? { task: outcome.data, status: task.status } : undefined,
      });
      return;
    }
    replace(task);
    if (outcome.kind === "invalid-credentials" || outcome.kind === "not-found") {
      return handleLost(outcome.kind, task.id);
    }
    if (outcome.kind === "conflict") {
      setFailure({ kind: "server" });
      router.refresh();
      return;
    }
    setFailure(outcome.kind === "fields" ? { kind: "server" } : outcome);
  }

  async function confirmDelete(task: TaskView) {
    setDeleting(null);
    setFailure(null);
    mark(task.id, true);
    const outcome = await submitAuth(`/api/tasks/${task.id}`, {}, fetch, "DELETE");
    mark(task.id, false);
    if (outcome.ok || outcome.kind === "not-found") {
      drop(task.id);
      showToast({ text: "Task deleted" });
      return;
    }
    if (outcome.kind === "invalid-credentials") return router.replace(loginHref("expired"));
    setFailure(
      outcome.kind === "fields" || outcome.kind === "conflict" ? { kind: "server" } : outcome,
    );
  }

  function panelDone(outcome: TaskPanelOutcome) {
    setPanel(null);
    if (outcome.kind === "signed-out") return router.replace(loginHref("expired"));
    if (outcome.kind === "gone") {
      if (outcome.taskId) drop(outcome.taskId);
      showToast({ text: "That task no longer exists." });
      return;
    }
    const { task, created } = outcome;
    setTasks((list) =>
      created ? [...list, task] : list.map((t) => (t.id === task.id ? task : t)),
    );
    setHighlight(task.id);
    showToast({ text: created ? `${task.title} added` : "Task saved" });
  }

  const openAdd = (overrides: Partial<TaskFormValues> = {}) =>
    setPanel({ initial: emptyTaskForm(overrides) });
  const openEdit = (task: TaskView) => setPanel({ task, initial: formFromTask(task, timeZone) });

  const tabs: { id: TaskTab; label: string }[] = [
    { id: "all", label: `All tasks (${tasks.length})` },
    { id: "mine", label: `My tasks (${mineCount})` },
    { id: "completed", label: `Completed (${stats.done})` },
  ];
  const subtitle =
    tab === "mine"
      ? `Everything assigned to ${myName}.`
      : tab === "completed"
        ? `${stats.done} ${stats.done === 1 ? "task" : "tasks"} completed so far.`
        : "Everything to get done before the big day.";

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-[32px] leading-10 font-semibold">Tasks</h1>
          <p className="text-sm text-fg-secondary">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => openAdd()}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
        >
          <Icon name="plus" size={20} />
          Add task
        </button>
      </header>

      {failure ? <FailureBanner failure={failure} onDismiss={() => setFailure(null)} /> : null}

      {tasks.length === 0 ? (
        <EmptyState onPick={(title) => openAdd({ title })} onAdd={() => openAdd()} />
      ) : (
        <>
          <ProgressStrip stats={stats} />

          <div
            role="tablist"
            aria-label="Task views"
            className="-mx-4 flex gap-1 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:px-0"
          >
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  "-mb-px min-h-11 shrink-0 border-b-2 px-3 text-sm whitespace-nowrap transition-colors",
                  tab === item.id
                    ? "border-primary font-medium text-fg"
                    : "border-transparent text-fg-secondary hover:text-fg",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 lg:min-w-56">
              <Icon
                name="search"
                size={20}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-secondary"
              />
              <input
                type="search"
                aria-label="Search tasks"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tasks…"
                className="min-h-11 w-full rounded-lg border border-control-border bg-surface pr-3 pl-10 text-base placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-control-border bg-surface px-3 text-sm lg:hidden"
            >
              <Icon name="tune" size={18} />
              Filters
              {activeFilterCount(filters) ? (
                <span className="rounded-full bg-primary px-1.5 text-xs text-on-primary">
                  {activeFilterCount(filters)}
                </span>
              ) : null}
            </button>
            <div className="hidden flex-wrap items-center gap-2 lg:flex">
              <FilterSelect
                label="Status"
                value={filters.status}
                onChange={(status) =>
                  setFilters((f) => ({ ...f, status: status as TaskFilters["status"] }))
                }
                options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
              />
              <FilterSelect
                label="Event"
                value={filters.eventId}
                onChange={(eventId) => setFilters((f) => ({ ...f, eventId }))}
                options={[
                  ...eventOptions(tasks, events, timeZone),
                  { value: "none", label: "General (no event)" },
                ]}
              />
              <FilterSelect
                label="Assigned to"
                value={filters.assignee}
                onChange={(assignee) => setFilters((f) => ({ ...f, assignee }))}
                options={[
                  ...members.map((m) => ({ value: m.membershipId, label: firstName(m.name) })),
                  { value: "none", label: "Unassigned" },
                ]}
              />
              <FilterSelect
                label="Priority"
                value={filters.priority}
                onChange={(priority) =>
                  setFilters((f) => ({ ...f, priority: priority as TaskFilters["priority"] }))
                }
                options={TASK_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))}
              />
              {activeFilterCount(filters) ? (
                <button
                  type="button"
                  onClick={() => setFilters(NO_FILTERS)}
                  className="min-h-11 px-2 text-sm font-medium text-primary hover:underline"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          </div>

          {shown.length === 0 ? (
            filtering ? (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
                <Icon name="filterOff" size={32} className="text-primary" />
                <h2 className="font-heading text-xl font-semibold">No tasks match your filters</h2>
                <p className="max-w-md text-sm text-fg-secondary">
                  Try clearing your search or filters to see all {tasks.length} tasks.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFilters(NO_FILTERS);
                    setQuery("");
                  }}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-subtle"
                >
                  Clear all filters
                </button>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-fg-secondary">
                {tab === "mine"
                  ? "Nothing is assigned to you yet."
                  : "No completed tasks yet. Tick a task when it's done."}
              </p>
            )
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <div
                aria-hidden="true"
                className={cn(
                  "hidden border-b border-border bg-subtle/60 px-4 py-2 text-xs font-medium text-fg-secondary",
                  TASK_GRID,
                )}
              >
                <span />
                <span>Task</span>
                <span>Event</span>
                <span>Assigned to</span>
                <span>Due</span>
                <span>Priority</span>
                <span>Status</span>
                <span />
              </div>
              <ul aria-label="Tasks" className="divide-y divide-border">
                {shown.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    timeZone={timeZone}
                    today={today}
                    busy={busy.has(task.id)}
                    highlighted={highlight === task.id}
                    onToggle={(t) =>
                      void changeStatus(t, t.status === "COMPLETED" ? "TODO" : "COMPLETED")
                    }
                    onStatus={(t, status) => void changeStatus(t, status)}
                    onEdit={openEdit}
                    onDelete={setDeleting}
                  />
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
      >
        {toast ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-fg px-4 py-3 text-sm text-background shadow-lg">
            <Icon name="check" size={18} />
            <span>{toast.text}</span>
            {toast.undo ? (
              <button
                type="button"
                onClick={() => {
                  const { task, status } = toast.undo!;
                  showToast(null);
                  void changeStatus(task, status, false);
                }}
                className="min-h-9 rounded-md px-2 font-semibold underline hover:bg-background/10"
              >
                Undo
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {sheetOpen ? (
        <FilterSheet
          filters={filters}
          members={members}
          eventChoices={eventOptions(tasks, events, timeZone)}
          count={(next) =>
            visibleTasks(tasks, { tab, filters: next, query, myMembershipId }).length
          }
          onApply={(next) => {
            setFilters(next);
            setSheetOpen(false);
          }}
          onClose={() => setSheetOpen(false)}
        />
      ) : null}

      {panel ? (
        <TaskPanel
          key={panel.task?.id ?? "add"}
          task={panel.task}
          initial={panel.initial}
          members={members}
          events={events}
          myMembershipId={myMembershipId}
          timeZone={timeZone}
          today={today}
          weddingDate={weddingDate}
          onClose={() => setPanel(null)}
          onDone={panelDone}
          onDelete={(task) => {
            setPanel(null);
            setDeleting(task);
          }}
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title={`Delete “${deleting.title}”?`}
          body={`This task will be removed for everyone in the wedding${deleting.event ? ` and from ${deleting.event.name}` : ""}. You can't undo this.`}
          cancelLabel="Cancel"
          confirmLabel="Delete task"
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete(deleting)}
        />
      ) : null}
    </div>
  );
}

/** Events that tasks can be filtered by: active ones, plus archived ones tasks still point to. */
function eventOptions(tasks: TaskView[], events: TaskEventOption[], timeZone: string) {
  const options = events.map((e) => ({
    value: e.id,
    label: `${e.name} · ${eventDay(e.startsAt, timeZone)}`,
  }));
  for (const task of tasks) {
    const event = task.event;
    if (event && !options.some((o) => o.value === event.id)) {
      options.push({ value: event.id, label: `${event.name} (archived)` });
    }
  }
  return options;
}

function ProgressStrip({ stats }: { stats: ReturnType<typeof taskStats> }) {
  const percent = stats.total ? Math.round((stats.done / stats.total) * 100) : 0;
  return (
    <section
      aria-label="Progress"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-1 items-center gap-4">
        <span className="text-sm font-medium whitespace-nowrap">
          {stats.done} of {stats.total} done
        </span>
        <span
          role="progressbar"
          aria-label="Tasks completed"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-full max-w-56 overflow-hidden rounded-full bg-subtle"
        >
          <span className="block h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs text-fg-secondary">
        <span>{stats.dueThisWeek} due this week</span>
        {stats.overdue ? (
          <>
            <span aria-hidden="true">·</span>
            <span className="rounded-full border border-error-fg/30 bg-error-bg px-2 py-0.5 font-medium text-error-fg">
              {stats.overdue} overdue
            </span>
          </>
        ) : null}
      </div>
    </section>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "min-h-11 w-36 appearance-none truncate rounded-lg border pr-8 pl-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none",
          value
            ? "border-primary bg-primary-tint text-fg"
            : "border-control-border bg-surface text-fg-secondary",
        )}
      >
        <option value="">{label}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {`${label}: ${option.label}`}
          </option>
        ))}
      </select>
      <Icon
        name="expand"
        size={18}
        className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-fg-secondary"
      />
    </label>
  );
}

/** Phones: all four filters in a bottom sheet (Stitch "Tasks — Filter Sheet"). */
function FilterSheet({
  filters,
  members,
  eventChoices,
  count,
  onApply,
  onClose,
}: {
  filters: TaskFilters;
  members: TaskMemberOption[];
  eventChoices: { value: string; label: string }[];
  count: (filters: TaskFilters) => number;
  onApply: (filters: TaskFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
  }, []);

  const groups: {
    key: keyof TaskFilters;
    label: string;
    any: string;
    options: { value: string; label: string }[];
  }[] = [
    {
      key: "status",
      label: "Status",
      any: "All",
      options: TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
    },
    {
      key: "eventId",
      label: "Event",
      any: "All events",
      options: [...eventChoices, { value: "none", label: "General (no event)" }],
    },
    {
      key: "assignee",
      label: "Assigned to",
      any: "Anyone",
      options: [
        ...members.map((m) => ({ value: m.membershipId, label: firstName(m.name) })),
        { value: "none", label: "Unassigned" },
      ],
    },
    {
      key: "priority",
      label: "Priority",
      any: "Any",
      options: TASK_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] })),
    },
  ];
  const total = count(draft);

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 bg-fg/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-sheet-title"
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
        className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-2xl bg-surface"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 id="filter-sheet-title" className="font-heading text-xl font-semibold">
            Filter tasks
          </h2>
          <button
            type="button"
            onClick={() => setDraft(NO_FILTERS)}
            className="min-h-11 px-2 text-sm font-medium text-primary"
          >
            Reset all
          </button>
        </div>
        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-4">
          {groups.map((group) => (
            <fieldset key={group.key} className="flex flex-col gap-2">
              <legend className="mb-2 text-xs font-medium text-fg-secondary">{group.label}</legend>
              <div className="flex flex-wrap gap-2">
                {[{ value: "", label: group.any }, ...group.options].map((option) => {
                  const selected = draft[group.key] === option.value;
                  return (
                    <button
                      key={option.value || "any"}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setDraft((d) => ({ ...d, [group.key]: option.value }))}
                      className={cn(
                        "inline-flex min-h-10 items-center rounded-full border px-3 text-sm",
                        selected
                          ? "border-primary bg-primary-tint font-medium"
                          : "border-border text-fg-secondary",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex gap-3 border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-tap flex-1 items-center justify-center rounded-lg border border-border text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApply(draft)}
            className="inline-flex min-h-tap flex-1 items-center justify-center rounded-lg bg-primary text-sm font-medium text-on-primary"
          >
            {`Show ${total} ${total === 1 ? "task" : "tasks"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onPick, onAdd }: { onPick: (title: string) => void; onAdd: () => void }) {
  return (
    <section className="flex flex-col items-center gap-5 rounded-xl border border-border bg-surface px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
        <Icon name="taskDone" size={28} />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-2xl font-semibold">No tasks yet</h2>
        <p className="max-w-md text-sm text-fg-secondary">
          Break the wedding into small to-dos and share them with your family. Start with a common
          one:
        </p>
      </div>
      <div className="flex max-w-lg flex-wrap justify-center gap-2">
        {STARTERS.map((title) => (
          <button
            key={title}
            type="button"
            onClick={() => onPick(title)}
            className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-background px-4 text-sm hover:border-primary hover:text-primary"
          >
            <Icon name="plus" size={18} />
            {title}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-hover"
      >
        <Icon name="plus" size={20} />
        Add your first task
      </button>
    </section>
  );
}

export function TasksSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-5xl animate-pulse flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10"
      aria-busy="true"
    >
      <span className="sr-only">Loading tasks…</span>
      <div className="h-10 w-36 rounded-lg bg-subtle" />
      <div className="h-14 rounded-xl bg-subtle" />
      <div className="h-10 w-80 max-w-full rounded bg-subtle" />
      <div className="h-11 rounded-lg bg-subtle" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="h-14 rounded-lg bg-subtle" />
        ))}
      </div>
    </div>
  );
}
