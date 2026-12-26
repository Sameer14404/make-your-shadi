import "server-only";

import type { ClientSession, PipelineStage, Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import { TaskModel, type TaskDocument } from "./model";
import type { TaskPriority, TaskStatus } from "./schemas";

/** Every query is scoped by weddingId (CLAUDE.md: tenant isolation). */

export type TaskFilter = {
  status?: TaskStatus;
  priority?: TaskPriority;
  /** null = general tasks (no event). */
  eventId?: Types.ObjectId | null;
  /** null = unassigned. */
  assignedMembershipId?: Types.ObjectId | null;
};

function matchOf(weddingId: Types.ObjectId, filter: TaskFilter): Record<string, unknown> {
  const match: Record<string, unknown> = { weddingId };
  if (filter.status) match.status = filter.status;
  if (filter.priority) match.priority = filter.priority;
  if (filter.eventId !== undefined) match.eventId = filter.eventId ?? null;
  if (filter.assignedMembershipId !== undefined) {
    match.assignedMembershipId = filter.assignedMembershipId ?? null;
  }
  return match;
}

/**
 * Open tasks first by due date (no date last), then completed ones, most
 * recently done first (DECISIONS #32–33).
 */
const DONE = { $eq: ["$status", "COMPLETED"] };
const ORDER: PipelineStage[] = [
  {
    $addFields: {
      _done: { $cond: [DONE, 1, 0] },
      // Due date only orders open tasks; completion time only orders completed ones.
      _noDue: { $cond: [DONE, 0, { $cond: [{ $ifNull: ["$dueDate", false] }, 0, 1] }] },
      _due: { $cond: [DONE, null, "$dueDate"] },
      _doneAt: { $cond: [DONE, "$completedAt", null] },
    },
  },
  { $sort: { _done: 1, _noDue: 1, _due: 1, _doneAt: -1, createdAt: -1, _id: 1 } },
  { $project: { _done: 0, _noDue: 0, _due: 0, _doneAt: 0 } },
];

export async function listWeddingTasks(
  weddingId: Types.ObjectId,
  filter: TaskFilter = {},
  page?: { skip: number; limit: number },
): Promise<TaskDocument[]> {
  await connectToDatabase();
  const pipeline: PipelineStage[] = [{ $match: matchOf(weddingId, filter) }, ...ORDER];
  if (page) pipeline.push({ $skip: page.skip }, { $limit: page.limit });
  return TaskModel.aggregate<TaskDocument>(pipeline).exec();
}

export async function countWeddingTasks(
  weddingId: Types.ObjectId,
  filter: TaskFilter = {},
): Promise<number> {
  await connectToDatabase();
  return TaskModel.countDocuments(matchOf(weddingId, filter)).exec();
}

export async function findWeddingTask(
  taskId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<TaskDocument | null> {
  await connectToDatabase();
  return TaskModel.findOne({ _id: taskId, weddingId }).lean<TaskDocument>().exec();
}

export async function insertTask(
  weddingId: Types.ObjectId,
  fields: Omit<TaskDocument, "_id" | "weddingId" | "createdAt" | "updatedAt" | "__v">,
): Promise<TaskDocument> {
  await connectToDatabase();
  const created = await TaskModel.create({ ...fields, weddingId });
  return created.toObject() as TaskDocument;
}

/** Applies the change only if nobody saved the task since `version` was read. */
export async function updateTaskIfUnchanged(
  taskId: Types.ObjectId,
  weddingId: Types.ObjectId,
  version: number,
  set: Record<string, unknown>,
  unset: string[],
): Promise<TaskDocument | null> {
  await connectToDatabase();
  const update: Record<string, unknown> = { $inc: { __v: 1 } };
  if (Object.keys(set).length) update.$set = set;
  if (unset.length) update.$unset = Object.fromEntries(unset.map((key) => [key, 1]));
  return TaskModel.findOneAndUpdate({ _id: taskId, weddingId, __v: version }, update, {
    new: true,
  })
    .lean<TaskDocument>()
    .exec();
}

export async function deleteWeddingTask(
  taskId: Types.ObjectId,
  weddingId: Types.ObjectId,
): Promise<boolean> {
  await connectToDatabase();
  const { deletedCount } = await TaskModel.deleteOne({ _id: taskId, weddingId }).exec();
  return deletedCount === 1;
}

/** A removed member's tasks become unassigned (DECISIONS #32), inside the removal transaction. */
export async function unassignMemberTasks(
  membershipId: Types.ObjectId,
  weddingId: Types.ObjectId,
  session: ClientSession,
): Promise<void> {
  await TaskModel.updateMany(
    { weddingId, assignedMembershipId: membershipId },
    { $unset: { assignedMembershipId: 1 }, $inc: { __v: 1 } },
    { session },
  ).exec();
}
