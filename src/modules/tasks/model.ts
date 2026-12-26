import mongoose, { Schema, type Model } from "mongoose";

import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from "./schemas";

/** `tasks` (DATABASE_DESIGN §36): hard deleted (§40). */
const taskSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true, ref: "Wedding" },
    title: { type: String, required: true },
    description: String,
    assignedMembershipId: { type: Schema.Types.ObjectId, ref: "WeddingMembership" },
    eventId: { type: Schema.Types.ObjectId, ref: "Event" },
    dueDate: Date,
    priority: { type: String, enum: TASK_PRIORITIES, required: true, default: "MEDIUM" },
    status: { type: String, enum: TASK_STATUSES, required: true, default: "TODO" },
    completedAt: Date,
  },
  { collection: "tasks", timestamps: true, strict: "throw" },
);

taskSchema.index({ weddingId: 1, status: 1 });
taskSchema.index({ weddingId: 1, dueDate: 1 });
taskSchema.index({ weddingId: 1, assignedMembershipId: 1, status: 1 });
taskSchema.index({ weddingId: 1, eventId: 1 });

export type TaskDocument = {
  _id: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  assignedMembershipId?: mongoose.Types.ObjectId;
  eventId?: mongoose.Types.ObjectId;
  dueDate?: Date;
  priority: TaskPriority;
  status: TaskStatus;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  __v: number;
};

export const TaskModel: Model<TaskDocument> =
  (mongoose.models.Task as Model<TaskDocument>) ?? mongoose.model<TaskDocument>("Task", taskSchema);
