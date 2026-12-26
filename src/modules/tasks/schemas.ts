import { z } from "zod";

import { objectIdSchema } from "@/lib/object-id";

/**
 * Wedding tasks (PRD 9.6, DATABASE_DESIGN §36–40, API_DESIGN §34–38,
 * DECISIONS #32–33). Due dates travel as ISO instants: midnight of the due
 * day in the wedding's time zone.
 */

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "COMPLETED"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
};
export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
};

export const TASK_TITLE_MAX = 200;
export const TASK_DESCRIPTION_MAX = 2000;
export const TASK_TITLE_REQUIRED = "Enter what needs doing";
export const MEMBER_NOT_FOUND = "Choose a member of this wedding";
export const EVENT_NOT_AVAILABLE = "Choose one of this wedding's current events";

export const TASK_PAGE_DEFAULT = 50;
export const TASK_PAGE_MAX = 100;

const title = z
  .string({ error: TASK_TITLE_REQUIRED })
  .trim()
  .min(1, TASK_TITLE_REQUIRED)
  .max(TASK_TITLE_MAX, `Use ${TASK_TITLE_MAX} characters or fewer`);
const instant = z.iso.datetime({ offset: true, error: "Enter a valid date" });
const reference = objectIdSchema.nullable().optional();

export const createTaskSchema = z.strictObject({
  title,
  description: z
    .string()
    .trim()
    .max(TASK_DESCRIPTION_MAX, `Use ${TASK_DESCRIPTION_MAX} characters or fewer`)
    .optional()
    .transform((value) => (value ? value : undefined)),
  assignedMembershipId: reference,
  eventId: reference,
  dueDate: instant.nullable().optional(),
  priority: z.enum(TASK_PRIORITIES, { error: "Choose a priority" }).default("MEDIUM"),
  status: z.enum(TASK_STATUSES, { error: "Choose a status" }).default("TODO"),
});
export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type CreateTaskData = z.output<typeof createTaskSchema>;

export const updateTaskSchema = z
  .strictObject({
    /** The version the form loaded; a newer saved version means a clash (409 CONFLICT). */
    version: z.number().int().min(0).optional(),
    title: title.optional(),
    description: z
      .union([
        z
          .string()
          .trim()
          .max(TASK_DESCRIPTION_MAX, `Use ${TASK_DESCRIPTION_MAX} characters or fewer`),
        z.null(),
      ])
      .transform((value) => (value ? value : null))
      .optional(),
    assignedMembershipId: reference,
    eventId: reference,
    dueDate: instant.nullable().optional(),
    priority: z.enum(TASK_PRIORITIES, { error: "Choose a priority" }).optional(),
    status: z.enum(TASK_STATUSES, { error: "Choose a status" }).optional(),
  })
  .refine(
    (input) =>
      Object.entries(input).some(([key, value]) => key !== "version" && value !== undefined),
    {
      message: "Change at least one detail",
    },
  );
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;
export type UpdateTaskData = z.output<typeof updateTaskSchema>;

const idOrNone = z.union([objectIdSchema, z.literal("none")]);

export const listTasksQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(TASK_PAGE_MAX).default(TASK_PAGE_DEFAULT),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  eventId: idOrNone.optional(),
  assignedMembershipId: idOrNone.optional(),
  mine: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});
export type ListTasksQuery = z.output<typeof listTasksQuerySchema>;

export type TaskView = {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  /** Midnight of the due day in the wedding's time zone, or null. */
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  /** Null when unassigned (also if the member has left). */
  assignee: { membershipId: string; name: string; role: "ADMIN" | "MANAGER" } | null;
  event: { id: string; name: string; startsAt: string; archivedAt: string | null } | null;
  /** Changes on every save; sent back with edits to catch clashes. */
  version: number;
};

/** What the Tasks page needs to fill its pickers. */
export type TaskMemberOption = { membershipId: string; name: string; role: "ADMIN" | "MANAGER" };
export type TaskEventOption = { id: string; name: string; startsAt: string };
