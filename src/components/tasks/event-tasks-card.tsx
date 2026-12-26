"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { TASKS_HREF, loginHref } from "@/components/auth/auth-routes";
import { submitAuth } from "@/components/auth/submit-auth";
import { Icon } from "@/components/icons";
import { cn } from "@/lib/cn";
import type { TaskView } from "@/modules/tasks/schemas";

import { dueText, initials, isOverdue, sortTasks } from "./task-format";

/** The event page's "Tasks for this event" (DECISIONS #33: built in the Tasks style). */
export function EventTasksCard({
  eventId,
  initialTasks,
  archived,
  timeZone,
  today,
}: {
  eventId: string;
  initialTasks: TaskView[];
  archived: boolean;
  timeZone: string;
  today: string;
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState(initialTasks);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const done = tasks.filter((t) => t.status === "COMPLETED").length;
  const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  async function toggle(task: TaskView) {
    const status = task.status === "COMPLETED" ? "TODO" : "COMPLETED";
    setBusy(task.id);
    setError(null);
    const outcome = await submitAuth<TaskView>(`/api/tasks/${task.id}`, { status }, fetch, "PATCH");
    setBusy(null);
    if (outcome.ok) {
      setTasks((list) => list.map((t) => (t.id === task.id ? outcome.data : t)));
      return;
    }
    if (outcome.kind === "invalid-credentials") return router.replace(loginHref("expired"));
    if (outcome.kind === "not-found") {
      setTasks((list) => list.filter((t) => t.id !== task.id));
      return;
    }
    setError(
      outcome.kind === "offline"
        ? "You're offline. Check your connection and try again."
        : "We couldn't update that task. Please try again.",
    );
  }

  return (
    <section
      aria-labelledby="event-tasks-title"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="event-tasks-title"
          className="flex items-center gap-2 text-xs font-semibold tracking-wide text-fg-secondary uppercase"
        >
          <Icon name="check" size={18} className="text-primary" />
          Tasks for this event
        </h2>
        {tasks.length ? (
          <span className="text-xs text-fg-secondary">
            {done} of {tasks.length} done
          </span>
        ) : null}
      </div>
      {tasks.length ? (
        <span
          role="progressbar"
          aria-label="Event tasks completed"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 overflow-hidden rounded-full bg-subtle"
        >
          <span className="block h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </span>
      ) : (
        <p className="text-sm text-fg-secondary italic">No tasks for this event yet.</p>
      )}
      {error ? (
        <p role="alert" className="text-sm text-error-fg">
          {error}
        </p>
      ) : null}
      {tasks.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {sortTasks(tasks).map((task) => {
            const isDone = task.status === "COMPLETED";
            return (
              <li key={task.id} className="flex items-center gap-2 py-1.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  aria-label={`${isDone ? "Mark as not done" : "Mark as done"}: ${task.title}`}
                  disabled={busy === task.id}
                  onClick={() => void toggle(task)}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-subtle disabled:opacity-60"
                >
                  <Icon
                    name={isDone ? "check" : "circle"}
                    size={22}
                    className={isDone ? "text-done-fg" : "text-control-border"}
                  />
                </button>
                <span
                  className={cn(
                    "min-w-0 flex-1 text-sm break-words",
                    isDone ? "text-fg-secondary line-through" : null,
                  )}
                >
                  {task.title}
                </span>
                {task.assignee ? (
                  <span
                    title={task.assignee.name}
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-tint text-[10px] font-semibold text-primary"
                  >
                    <span aria-hidden="true">{initials(task.assignee.name)}</span>
                    <span className="sr-only">{`Assigned to ${task.assignee.name}`}</span>
                  </span>
                ) : null}
                <span
                  className={cn(
                    "w-24 shrink-0 text-right text-xs",
                    isOverdue(task, timeZone, today)
                      ? "font-medium text-error-fg"
                      : "text-fg-secondary",
                  )}
                >
                  {dueText(task, timeZone, today)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-4">
        {archived ? null : (
          <Link
            href={`${TASKS_HREF}?event=${eventId}`}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <Icon name="plus" size={18} />
            Add task for this event
          </Link>
        )}
        {tasks.length ? (
          <Link
            href={TASKS_HREF}
            className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-secondary hover:text-fg hover:underline"
          >
            All tasks
          </Link>
        ) : null}
      </div>
    </section>
  );
}
