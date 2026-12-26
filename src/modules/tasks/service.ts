import "server-only";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import type { EventDocument } from "@/modules/events/model";
import {
  findWeddingEvent,
  findWeddingEventsByIds,
  listWeddingEvents,
} from "@/modules/events/repository";
import { listMembersWithUsers } from "@/modules/memberships/repository";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { AppError } from "@/server/http/app-error";
import { pagePagination, type PagePagination } from "@/server/http/responses";

import type { TaskDocument } from "./model";
import {
  countWeddingTasks,
  deleteWeddingTask,
  findWeddingTask,
  insertTask,
  listWeddingTasks,
  updateTaskIfUnchanged,
  type TaskFilter,
} from "./repository";
import {
  EVENT_NOT_AVAILABLE,
  MEMBER_NOT_FOUND,
  type CreateTaskData,
  type ListTasksQuery,
  type TaskEventOption,
  type TaskMemberOption,
  type TaskView,
  type UpdateTaskData,
} from "./schemas";

/**
 * Tasks of the signed-in user's wedding (PRD 9.6). Admins and Managers have
 * the same rights. The wedding always comes from the membership; a task of
 * another wedding is a 404, and a member or event of another wedding is
 * refused like a missing one (DECISIONS #33).
 */

type Scope = { weddingId: Types.ObjectId; membershipId: Types.ObjectId };

async function scopeOf(user: PublicUser): Promise<Scope> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return {
    weddingId: new Types.ObjectId(current.wedding._id),
    membershipId: new Types.ObjectId(current.membershipId),
  };
}

const taskConflict = () =>
  new AppError("CONFLICT", "Someone else changed this task. Reload it and try again.");

const invalid = (field: string, message: string) =>
  new AppError("VALIDATION_ERROR", message, { details: { [field]: message } });

/** Members (with names) of the wedding, keyed by membership id. */
async function memberMap(weddingId: Types.ObjectId) {
  const members = await listMembersWithUsers(weddingId);
  return new Map(
    members
      .filter((m) => m.user !== null)
      .map((m) => [
        m._id.toString(),
        { membershipId: m._id.toString(), name: m.user!.name, role: m.role } as TaskMemberOption,
      ]),
  );
}

async function eventMap(weddingId: Types.ObjectId, tasks: TaskDocument[]) {
  const ids = [
    ...new Set(tasks.flatMap((task) => (task.eventId ? [task.eventId.toString()] : []))),
  ].map((id) => new Types.ObjectId(id));
  const events = await findWeddingEventsByIds(weddingId, ids);
  return new Map(events.map((event) => [event._id.toString(), event]));
}

function toTaskView(
  task: TaskDocument,
  members: Map<string, TaskMemberOption>,
  events: Map<string, EventDocument>,
): TaskView {
  const assignee = task.assignedMembershipId
    ? (members.get(task.assignedMembershipId.toString()) ?? null)
    : null;
  const event = task.eventId ? events.get(task.eventId.toString()) : undefined;
  return {
    id: task._id.toString(),
    title: task.title,
    description: task.description ?? null,
    priority: task.priority,
    status: task.status,
    dueDate: task.dueDate ? task.dueDate.toISOString() : null,
    completedAt: task.completedAt ? task.completedAt.toISOString() : null,
    createdAt: task.createdAt.toISOString(),
    assignee,
    event: event
      ? {
          id: event._id.toString(),
          name: event.name,
          startsAt: event.startsAt.toISOString(),
          archivedAt: event.archivedAt ? event.archivedAt.toISOString() : null,
        }
      : null,
    version: task.__v,
  };
}

async function viewsOf(weddingId: Types.ObjectId, tasks: TaskDocument[]): Promise<TaskView[]> {
  const [members, events] = await Promise.all([memberMap(weddingId), eventMap(weddingId, tasks)]);
  return tasks.map((task) => toTaskView(task, members, events));
}

const asId = (value: string | "none" | undefined) =>
  value === undefined ? undefined : value === "none" ? null : new Types.ObjectId(value);

/** GET /api/tasks: filtered and paged. */
export async function listTasks(
  user: PublicUser,
  query: ListTasksQuery,
): Promise<{ data: TaskView[]; pagination: PagePagination }> {
  const { weddingId, membershipId } = await scopeOf(user);
  const filter: TaskFilter = {
    status: query.status,
    priority: query.priority,
    eventId: asId(query.eventId),
    assignedMembershipId: asId(query.assignedMembershipId),
  };
  if (query.mine) {
    // An explicit different assignee and "mine" can't both match.
    if (
      filter.assignedMembershipId !== undefined &&
      !filter.assignedMembershipId?.equals(membershipId)
    ) {
      return { data: [], pagination: pagePagination(query.page, query.limit, 0) };
    }
    filter.assignedMembershipId = membershipId;
  }
  const [tasks, total] = await Promise.all([
    listWeddingTasks(weddingId, filter, {
      skip: (query.page - 1) * query.limit,
      limit: query.limit,
    }),
    countWeddingTasks(weddingId, filter),
  ]);
  return {
    data: await viewsOf(weddingId, tasks),
    pagination: pagePagination(query.page, query.limit, total),
  };
}

export type TaskBoard = {
  tasks: TaskView[];
  members: TaskMemberOption[];
  /** Active events, by start: what a task can be linked to. */
  events: TaskEventOption[];
  myMembershipId: string;
};

/** Everything the Tasks page needs in one go (a wedding has tens of tasks, not thousands). */
export async function getTaskBoard(user: PublicUser): Promise<TaskBoard> {
  const { weddingId, membershipId } = await scopeOf(user);
  const [tasks, members, activeEvents] = await Promise.all([
    listWeddingTasks(weddingId),
    memberMap(weddingId),
    listWeddingEvents(weddingId),
  ]);
  const events = await eventMap(weddingId, tasks);
  return {
    tasks: tasks.map((task) => toTaskView(task, members, events)),
    members: [...members.values()],
    events: activeEvents.map((event) => ({
      id: event._id.toString(),
      name: event.name,
      startsAt: event.startsAt.toISOString(),
    })),
    myMembershipId: membershipId.toString(),
  };
}

/** Tasks linked to one event (the event page). */
export async function listEventTasks(
  user: PublicUser,
  eventId: Types.ObjectId,
): Promise<TaskView[]> {
  const { weddingId } = await scopeOf(user);
  return viewsOf(weddingId, await listWeddingTasks(weddingId, { eventId }));
}

async function requireTask(weddingId: Types.ObjectId, taskId: Types.ObjectId) {
  const task = await findWeddingTask(taskId, weddingId);
  if (!task) throw new AppError("NOT_FOUND", "Task not found");
  return task;
}

export async function getTask(user: PublicUser, taskId: Types.ObjectId): Promise<TaskView> {
  const { weddingId } = await scopeOf(user);
  const [view] = await viewsOf(weddingId, [await requireTask(weddingId, taskId)]);
  return view;
}

/** New links need a current member and an active event of this wedding. */
async function checkMember(weddingId: Types.ObjectId, id: string) {
  const members = await memberMap(weddingId);
  if (!members.has(id)) throw invalid("assignedMembershipId", MEMBER_NOT_FOUND);
}

async function checkEvent(weddingId: Types.ObjectId, id: string) {
  const event = await findWeddingEvent(new Types.ObjectId(id), weddingId);
  if (!event || event.archivedAt) throw invalid("eventId", EVENT_NOT_AVAILABLE);
}

export async function createTask(
  user: PublicUser,
  input: CreateTaskData,
  now = new Date(),
): Promise<TaskView> {
  const { weddingId } = await scopeOf(user);
  if (input.assignedMembershipId) await checkMember(weddingId, input.assignedMembershipId);
  if (input.eventId) await checkEvent(weddingId, input.eventId);

  const created = await insertTask(weddingId, {
    title: input.title,
    ...(input.description ? { description: input.description } : {}),
    ...(input.assignedMembershipId
      ? { assignedMembershipId: new Types.ObjectId(input.assignedMembershipId) }
      : {}),
    ...(input.eventId ? { eventId: new Types.ObjectId(input.eventId) } : {}),
    ...(input.dueDate ? { dueDate: new Date(input.dueDate) } : {}),
    priority: input.priority,
    status: input.status,
    ...(input.status === "COMPLETED" ? { completedAt: now } : {}),
  });
  const [view] = await viewsOf(weddingId, [created]);
  return view;
}

export async function updateTask(
  user: PublicUser,
  taskId: Types.ObjectId,
  input: UpdateTaskData,
  now = new Date(),
): Promise<TaskView> {
  const { weddingId } = await scopeOf(user);
  const current = await requireTask(weddingId, taskId);
  // The form sends the version it loaded: someone else's save since then is a clash.
  if (input.version !== undefined && input.version !== current.__v) throw taskConflict();

  const set: Record<string, unknown> = {};
  const unset: string[] = [];

  if (input.title !== undefined) set.title = input.title;
  if (input.description !== undefined) {
    if (input.description) set.description = input.description;
    else unset.push("description");
  }
  if (input.priority !== undefined) set.priority = input.priority;

  // Keeping an existing link is fine even if its member left or event was
  // archived; a changed link must be valid now.
  if (input.assignedMembershipId !== undefined) {
    const id = input.assignedMembershipId;
    if (id === null) unset.push("assignedMembershipId");
    else if (id !== current.assignedMembershipId?.toString()) {
      await checkMember(weddingId, id);
      set.assignedMembershipId = new Types.ObjectId(id);
    }
  }
  if (input.eventId !== undefined) {
    const id = input.eventId;
    if (id === null) unset.push("eventId");
    else if (id !== current.eventId?.toString()) {
      await checkEvent(weddingId, id);
      set.eventId = new Types.ObjectId(id);
    }
  }
  if (input.dueDate !== undefined) {
    if (input.dueDate) set.dueDate = new Date(input.dueDate);
    else unset.push("dueDate");
  }
  if (input.status !== undefined && input.status !== current.status) {
    set.status = input.status;
    if (input.status === "COMPLETED") set.completedAt = now;
    else unset.push("completedAt");
  }

  const updated = await updateTaskIfUnchanged(taskId, weddingId, current.__v, set, unset);
  if (!updated) {
    if (!(await findWeddingTask(taskId, weddingId))) {
      throw new AppError("NOT_FOUND", "Task not found");
    }
    throw taskConflict();
  }
  const [view] = await viewsOf(weddingId, [updated]);
  return view;
}

export async function deleteTask(user: PublicUser, taskId: Types.ObjectId): Promise<void> {
  const { weddingId } = await scopeOf(user);
  if (!(await deleteWeddingTask(taskId, weddingId))) {
    throw new AppError("NOT_FOUND", "Task not found");
  }
}
