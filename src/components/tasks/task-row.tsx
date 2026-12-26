"use client";

import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";
import { TASK_STATUSES, type TaskStatus, type TaskView } from "@/modules/tasks/schemas";

import {
  PRIORITY_DOT,
  STATUS_PILL,
  dueText,
  firstName,
  initials,
  isOverdue,
  priorityLabel,
  statusLabel,
} from "./task-format";

/** Columns of the desktop list (Stitch "Tasks — Default"). */
export const TASK_GRID =
  "lg:grid lg:grid-cols-[40px_minmax(0,2fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,0.7fr)_minmax(0,1fr)_44px] lg:items-center lg:gap-3";

export function TaskRow({
  task,
  timeZone,
  today,
  busy,
  highlighted,
  onToggle,
  onStatus,
  onEdit,
  onDelete,
}: {
  task: TaskView;
  timeZone: string;
  today: string;
  busy: boolean;
  highlighted: boolean;
  onToggle: (task: TaskView) => void;
  onStatus: (task: TaskView, status: TaskStatus) => void;
  onEdit: (task: TaskView) => void;
  onDelete: (task: TaskView) => void;
}) {
  const done = task.status === "COMPLETED";
  const overdue = isOverdue(task, timeZone, today);
  const event = task.event;

  return (
    <li
      aria-label={task.title}
      className={cn(
        "relative flex gap-3 px-4 py-3 transition-colors",
        TASK_GRID,
        done ? "bg-subtle/40" : null,
        highlighted ? "bg-primary-tint/50" : null,
      )}
    >
      <TickButton task={task} busy={busy} onToggle={onToggle} />

      <div className="flex min-w-0 flex-1 flex-col gap-2 lg:contents">
        <div className="min-w-0 pr-10 lg:pr-0">
          <button
            type="button"
            onClick={() => onEdit(task)}
            className="block w-full min-w-0 text-left focus-visible:underline"
          >
            <span
              className={cn(
                "block text-sm font-medium break-words",
                done ? "text-fg-secondary line-through" : "text-fg",
              )}
            >
              {task.title}
            </span>
            {task.description ? (
              <span className="block truncate text-xs text-fg-secondary">{task.description}</span>
            ) : null}
            {done && task.completedAt ? (
              <span className="block text-xs text-fg-secondary">
                {`Completed on ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(new Date(task.completedAt))}`}
              </span>
            ) : null}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs lg:contents">
          <span className="lg:block">
            <span
              className={cn(
                "inline-flex max-w-full items-center truncate rounded-full px-2 py-0.5 text-xs font-medium",
                event
                  ? event.archivedAt
                    ? "bg-subtle text-fg-secondary"
                    : "bg-primary-tint text-fg"
                  : "bg-subtle text-fg-secondary",
              )}
            >
              <span className="sr-only">Event: </span>
              {event ? `${event.name}${event.archivedAt ? " (archived)" : ""}` : "General"}
            </span>
          </span>

          <span className="inline-flex min-w-0 items-center gap-1.5 text-sm">
            <span className="sr-only">Assigned to: </span>
            {task.assignee ? (
              <>
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-tint text-[10px] font-semibold text-primary"
                >
                  {initials(task.assignee.name)}
                </span>
                <span className="truncate">{firstName(task.assignee.name)}</span>
              </>
            ) : (
              <span className="text-fg-secondary">Unassigned</span>
            )}
          </span>

          <span
            className={cn(
              "text-sm lg:whitespace-nowrap lg:text-xs xl:text-sm",
              overdue ? "font-medium text-error-fg" : "text-fg-secondary",
            )}
          >
            <span className="sr-only">Due: </span>
            {dueText(task, timeZone, today)}
          </span>

          <span className="inline-flex items-center gap-1.5 text-sm text-fg-secondary">
            <span
              aria-hidden="true"
              className={cn("size-2 rounded-full", PRIORITY_DOT[task.priority])}
            />
            <span className="sr-only">Priority: </span>
            {priorityLabel(task.priority)}
          </span>

          <StatusMenu task={task} busy={busy} onStatus={onStatus} />
        </div>
      </div>

      <div className="absolute top-3 right-3 lg:static">
        <RowMenu task={task} onEdit={onEdit} onDelete={onDelete} />
      </div>
    </li>
  );
}

function TickButton({
  task,
  busy,
  onToggle,
}: {
  task: TaskView;
  busy: boolean;
  onToggle: (task: TaskView) => void;
}) {
  const done = task.status === "COMPLETED";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={`${done ? "Mark as not done" : "Mark as done"}: ${task.title}`}
      disabled={busy}
      onClick={() => onToggle(task)}
      className="-m-1.5 flex size-11 shrink-0 items-center justify-center self-start rounded-full hover:bg-subtle disabled:opacity-60 lg:self-center"
    >
      <Icon
        name={done ? "check" : "circle"}
        size={24}
        className={done ? "text-done-fg" : "text-control-border"}
      />
    </button>
  );
}

function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, ref]);
}

const menuItem =
  "flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-subtle";

function StatusMenu({
  task,
  busy,
  onStatus,
}: {
  task: TaskView;
  busy: boolean;
  onStatus: (task: TaskView, status: TaskStatus) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useDismiss(open, () => setOpen(false), ref);
  return (
    <span ref={ref} className="relative lg:justify-self-start">
      <button
        type="button"
        disabled={busy}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Status: ${statusLabel(task.status)}. Change status`}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex min-h-8 items-center gap-0.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap disabled:opacity-60",
          STATUS_PILL[task.status],
        )}
      >
        {statusLabel(task.status)}
        <Icon name="expand" size={16} />
      </button>
      {open ? (
        <span className="absolute top-9 right-0 z-20 flex w-40 flex-col rounded-lg border border-border bg-surface p-1 shadow-lg lg:left-0">
          {TASK_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              aria-current={status === task.status ? "true" : undefined}
              className={cn(menuItem, status === task.status ? "font-medium" : null)}
              onClick={() => {
                setOpen(false);
                if (status !== task.status) onStatus(task, status);
              }}
            >
              <span aria-hidden="true" className={cn("size-2 rounded-full", STATUS_PILL[status])} />
              {statusLabel(status)}
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}

function RowMenu({
  task,
  onEdit,
  onDelete,
}: {
  task: TaskView;
  onEdit: (task: TaskView) => void;
  onDelete: (task: TaskView) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), ref);
  return (
    <div ref={ref} className="relative -my-1.5 -mr-2">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Actions for ${task.title}`}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-full hover:bg-subtle"
      >
        <Icon name="more" size={22} />
      </button>
      {open ? (
        <div className="absolute top-11 right-0 z-20 flex w-40 flex-col rounded-lg border border-border bg-surface p-1 shadow-lg">
          <button
            type="button"
            className={menuItem}
            onClick={() => {
              setOpen(false);
              onEdit(task);
            }}
          >
            <Icon name="edit" size={18} />
            Edit
          </button>
          <button
            type="button"
            className={menuItem}
            onClick={() => {
              setOpen(false);
              onDelete(task);
            }}
          >
            <Icon name="delete" size={18} />
            Delete
          </button>
        </div>
      ) : null}
    </div>
  );
}
