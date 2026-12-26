import { daysBetween, utcToZoned, zonedToUtc } from "@/lib/dates";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  type TaskPriority,
  type TaskStatus,
  type TaskView,
} from "@/modules/tasks/schemas";

/** Status pill colours, as on the dashboard. */
export const STATUS_PILL: Record<TaskStatus, string> = {
  TODO: "bg-pending-bg text-pending-fg",
  IN_PROGRESS: "bg-progress-bg text-progress-fg",
  COMPLETED: "bg-done-bg text-done-fg",
};
/** Solid status colours for small dots, which the pale pill backgrounds are too light for. */
export const STATUS_DOT: Record<TaskStatus, string> = {
  TODO: "bg-pending-fg",
  IN_PROGRESS: "bg-progress-fg",
  COMPLETED: "bg-done-fg",
};
export const PRIORITY_DOT: Record<TaskPriority, string> = {
  HIGH: "bg-primary",
  MEDIUM: "bg-primary/60",
  LOW: "bg-control-border",
};
export const statusLabel = (status: TaskStatus) => STATUS_LABELS[status];
export const priorityLabel = (priority: TaskPriority) => PRIORITY_LABELS[priority];

const dateOnly = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** "2027-02-08" → "8 Feb" */
export function dayMonth(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dateOnly(date));
}

export function addDays(date: string, days: number): string {
  const at = dateOnly(date);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

/** The due day in the wedding's time zone, or null. */
export const dueDay = (task: Pick<TaskView, "dueDate">, timeZone: string) =>
  task.dueDate ? utcToZoned(task.dueDate, timeZone).date : null;

/** The API's due date: midnight of that day in the wedding's time zone (API_DESIGN §35). */
export const dueInstant = (date: string, timeZone: string) =>
  zonedToUtc(date, "00:00", timeZone).toISOString();

export function isOverdue(task: TaskView, timeZone: string, today: string): boolean {
  const day = dueDay(task, timeZone);
  return task.status !== "COMPLETED" && day !== null && day < today;
}

/** "Overdue · 3 Feb", "Today", "Tomorrow", "8 Feb", "No date". */
export function dueText(task: TaskView, timeZone: string, today: string): string {
  const day = dueDay(task, timeZone);
  if (!day) return "No date";
  if (isOverdue(task, timeZone, today)) return `Overdue · ${dayMonth(day)}`;
  if (task.status !== "COMPLETED") {
    if (day === today) return "Today";
    if (day === addDays(today, 1)) return "Tomorrow";
  }
  return dayMonth(day);
}

export type TaskStats = { total: number; done: number; dueThisWeek: number; overdue: number };

/** Progress strip: "due this week" = open tasks due today through 6 days ahead. */
export function taskStats(tasks: TaskView[], timeZone: string, today: string): TaskStats {
  let done = 0;
  let dueThisWeek = 0;
  let overdue = 0;
  for (const task of tasks) {
    if (task.status === "COMPLETED") {
      done += 1;
      continue;
    }
    const day = dueDay(task, timeZone);
    if (!day) continue;
    if (day < today) overdue += 1;
    else if (daysBetween(today, day) <= 6) dueThisWeek += 1;
  }
  return { total: tasks.length, done, dueThisWeek, overdue };
}

export type TaskTab = "all" | "mine" | "completed";
export type TaskFilters = {
  status: TaskStatus | "";
  /** "" = any, "none" = general. */
  eventId: string;
  /** "" = anyone, "none" = unassigned. */
  assignee: string;
  priority: TaskPriority | "";
};
export const NO_FILTERS: TaskFilters = { status: "", eventId: "", assignee: "", priority: "" };
export const activeFilterCount = (filters: TaskFilters) =>
  Object.values(filters).filter(Boolean).length;

/** Open tasks by due date (undated last), then completed ones, newest done first. */
export function sortTasks(tasks: TaskView[]): TaskView[] {
  const key = (t: TaskView) => (t.status === "COMPLETED" ? 1 : 0);
  return [...tasks].sort((a, b) => {
    if (key(a) !== key(b)) return key(a) - key(b);
    if (key(a) === 1) return (b.completedAt ?? "").localeCompare(a.completedAt ?? "");
    if (!a.dueDate !== !b.dueDate) return a.dueDate ? -1 : 1;
    const byDue = (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
    return byDue || b.createdAt.localeCompare(a.createdAt);
  });
}

export function visibleTasks(
  tasks: TaskView[],
  {
    tab,
    filters,
    query,
    myMembershipId,
  }: {
    tab: TaskTab;
    filters: TaskFilters;
    query: string;
    myMembershipId: string;
  },
): TaskView[] {
  const q = query.trim().toLowerCase();
  return sortTasks(
    tasks.filter((task) => {
      if (tab === "mine" && task.assignee?.membershipId !== myMembershipId) return false;
      if (tab === "completed" && task.status !== "COMPLETED") return false;
      if (filters.status && task.status !== filters.status) return false;
      if (filters.priority && task.priority !== filters.priority) return false;
      if (
        filters.eventId === "none"
          ? task.event !== null
          : filters.eventId && task.event?.id !== filters.eventId
      ) {
        return false;
      }
      if (
        filters.assignee === "none"
          ? task.assignee !== null
          : filters.assignee && task.assignee?.membershipId !== filters.assignee
      ) {
        return false;
      }
      if (!q) return true;
      return [task.title, task.description, task.event?.name, task.assignee?.name]
        .filter(Boolean)
        .some((text) => text!.toLowerCase().includes(q));
    }),
  );
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

/** "12 Feb" from an event start, in the wedding's time zone. */
export const eventDay = (startsAt: string, timeZone: string) =>
  dayMonth(utcToZoned(startsAt, timeZone).date);

/**
 * A short name for each member: the first name, or the full name when two
 * members share a first name, so filters never show "Claude" twice.
 */
export function memberLabels(
  members: { membershipId: string; name: string }[],
): Map<string, string> {
  const counts = new Map<string, number>();
  for (const member of members) {
    const first = firstName(member.name).toLowerCase();
    counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  return new Map(
    members.map((member) => [
      member.membershipId,
      (counts.get(firstName(member.name).toLowerCase()) ?? 0) > 1
        ? member.name.trim()
        : firstName(member.name),
    ]),
  );
}
