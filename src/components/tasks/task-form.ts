import {
  TASK_DESCRIPTION_MAX,
  TASK_TITLE_MAX,
  TASK_TITLE_REQUIRED,
  type TaskPriority,
  type TaskStatus,
  type TaskView,
} from "@/modules/tasks/schemas";

import { dueDay, dueInstant } from "./task-format";

/** The Add/Edit task form (Stitch "Tasks — Add / Edit Task Panel"). */
export type TaskFormValues = {
  title: string;
  description: string;
  /** "" = general (no event). */
  eventId: string;
  /** "" = unassigned. */
  assignee: string;
  /** YYYY-MM-DD in the wedding's time zone, or "". */
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
};
export type TaskFormField = keyof TaskFormValues;
export type TaskFormErrors = Partial<Record<TaskFormField, string>>;

export function emptyTaskForm(overrides: Partial<TaskFormValues> = {}): TaskFormValues {
  return {
    title: "",
    description: "",
    eventId: "",
    assignee: "",
    dueDate: "",
    priority: "MEDIUM",
    status: "TODO",
    ...overrides,
  };
}

export function formFromTask(task: TaskView, timeZone: string): TaskFormValues {
  return {
    title: task.title,
    description: task.description ?? "",
    eventId: task.event?.id ?? "",
    assignee: task.assignee?.membershipId ?? "",
    dueDate: dueDay(task, timeZone) ?? "",
    priority: task.priority,
    status: task.status,
  };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateTaskForm(values: TaskFormValues): TaskFormErrors {
  const errors: TaskFormErrors = {};
  const title = values.title.trim();
  if (!title) errors.title = TASK_TITLE_REQUIRED;
  else if (title.length > TASK_TITLE_MAX)
    errors.title = `Use ${TASK_TITLE_MAX} characters or fewer`;
  if (values.description.trim().length > TASK_DESCRIPTION_MAX) {
    errors.description = `Use ${TASK_DESCRIPTION_MAX} characters or fewer`;
  }
  if (values.dueDate && !DATE.test(values.dueDate)) errors.dueDate = "Choose a valid date";
  return errors;
}

export function createPayload(values: TaskFormValues, timeZone: string) {
  return {
    title: values.title.trim(),
    ...(values.description.trim() ? { description: values.description.trim() } : {}),
    ...(values.eventId ? { eventId: values.eventId } : {}),
    ...(values.assignee ? { assignedMembershipId: values.assignee } : {}),
    ...(values.dueDate ? { dueDate: dueInstant(values.dueDate, timeZone) } : {}),
    priority: values.priority,
    status: values.status,
  };
}

/** PATCH body: only what changed ("" clears the description, null clears links and date). */
export function patchPayload(
  initial: TaskFormValues,
  values: TaskFormValues,
  timeZone: string,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (values.title.trim() !== initial.title.trim()) patch.title = values.title.trim();
  if (values.description.trim() !== initial.description.trim()) {
    patch.description = values.description.trim();
  }
  if (values.eventId !== initial.eventId) patch.eventId = values.eventId || null;
  if (values.assignee !== initial.assignee) patch.assignedMembershipId = values.assignee || null;
  if (values.dueDate !== initial.dueDate) {
    patch.dueDate = values.dueDate ? dueInstant(values.dueDate, timeZone) : null;
  }
  if (values.priority !== initial.priority) patch.priority = values.priority;
  if (values.status !== initial.status) patch.status = values.status;
  return patch;
}

export function isDirty(initial: TaskFormValues, values: TaskFormValues): boolean {
  return (Object.keys(initial) as TaskFormField[]).some(
    (key) => String(initial[key]).trim() !== String(values[key]).trim(),
  );
}

export function formErrorsFromServer(fields: Record<string, string>): TaskFormErrors {
  const errors: TaskFormErrors = {};
  for (const [key, message] of Object.entries(fields)) {
    if (key === "assignedMembershipId") errors.assignee = message;
    else if (key in emptyTaskForm()) errors[key as TaskFormField] = message;
  }
  return errors;
}
