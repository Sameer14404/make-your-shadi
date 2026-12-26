"use client";

import { useState } from "react";

import { TASKS_HREF } from "@/components/auth/auth-routes";
import { cn } from "@/lib/cn";
import type { DashboardTask, TaskStatus } from "@/modules/dashboard/schemas";

import { dueLabel, mediumDate } from "./format";
import { CardLink, ComingSoonNote, DashCard } from "./parts";

const STATUS: Record<TaskStatus, { label: string; className: string }> = {
  TODO: { label: "To do", className: "bg-pending-bg text-pending-fg" },
  IN_PROGRESS: { label: "In progress", className: "bg-progress-bg text-progress-fg" },
  COMPLETED: { label: "Done", className: "bg-done-bg text-done-fg" },
};

type Filter = "ALL" | TaskStatus;

/** Upcoming tasks (PRD 9.3) in the Stitch "Home" table style, with status chips. */
export function TasksCard({
  tasks,
  today,
  sample,
}: {
  tasks: DashboardTask[];
  today: string;
  sample: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("ALL");
  const shown = filter === "ALL" ? tasks : tasks.filter((t) => t.status === filter);
  const chips: { value: Filter; label: string }[] = [
    { value: "ALL", label: `All (${tasks.length})` },
    { value: "TODO", label: "To do" },
    { value: "IN_PROGRESS", label: "In progress" },
  ];

  return (
    <DashCard
      title="Upcoming tasks"
      icon="check"
      sample={sample}
      action={
        <div role="group" aria-label="Filter tasks" className="hidden gap-2 sm:flex">
          {chips.map((chip) => (
            <FilterChip key={chip.value} chip={chip} filter={filter} onChange={setFilter} />
          ))}
        </div>
      }
    >
      <div role="group" aria-label="Filter tasks" className="mb-3 flex flex-wrap gap-2 sm:hidden">
        {chips.map((chip) => (
          <FilterChip key={chip.value} chip={chip} filter={filter} onChange={setFilter} />
        ))}
      </div>

      {/* Desktop: table */}
      <div className="hidden md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-subtle text-xs text-fg-secondary">
              <th scope="col" className="rounded-l-lg px-3 py-2.5 font-medium">
                Task
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Event
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Assigned to
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                Due date
              </th>
              <th scope="col" className="rounded-r-lg px-3 py-2.5 font-medium">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map((task) => (
              <tr key={task.id}>
                <td className="px-3 py-3.5">{task.title}</td>
                <td className="px-3 py-3.5 text-fg-secondary">{task.eventName ?? "—"}</td>
                <td className="px-3 py-3.5">{task.assigneeName ?? "Unassigned"}</td>
                <td className="px-3 py-3.5 text-fg-secondary">
                  {task.dueDate ? mediumDate(task.dueDate) : "No date"}
                </td>
                <td className="px-3 py-3.5">
                  <StatusPill status={task.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: list */}
      <ul className="flex flex-col divide-y divide-border md:hidden">
        {shown.map((task) => (
          <li key={task.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span>{task.title}</span>
              <span className="text-xs text-fg-secondary">
                {[task.assigneeName, task.dueDate ? dueLabel(task.dueDate, today) : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            <StatusPill status={task.status} />
          </li>
        ))}
      </ul>

      {shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-fg-secondary">
          {tasks.length === 0 ? "No open tasks. Everything is done!" : "No tasks with this status."}
        </p>
      ) : null}
      {sample ? (
        <ComingSoonNote>
          These tasks are an example. Add your first task and yours will appear here.
        </ComingSoonNote>
      ) : null}
      <div className="mt-3 flex justify-end">
        <CardLink href={TASKS_HREF}>{sample ? "Go to tasks" : "View all tasks"}</CardLink>
      </div>
    </DashCard>
  );
}

function FilterChip({
  chip,
  filter,
  onChange,
}: {
  chip: { value: Filter; label: string };
  filter: Filter;
  onChange: (value: Filter) => void;
}) {
  const selected = chip.value === filter;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onChange(chip.value)}
      className={cn(
        "inline-flex min-h-9 items-center rounded-full border px-3 text-sm transition-colors",
        selected
          ? "border-primary-tint bg-primary-tint font-medium text-fg"
          : "border-border bg-surface text-fg-secondary hover:text-fg",
      )}
    >
      {chip.label}
    </button>
  );
}

function StatusPill({ status }: { status: TaskStatus }) {
  const { label, className } = STATUS[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium",
        className,
      )}
    >
      {label}
    </span>
  );
}
