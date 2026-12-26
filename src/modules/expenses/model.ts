import mongoose, { Schema, type Model } from "mongoose";

import { EXPENSE_CATEGORIES, type ExpenseCategory } from "./schemas";

/** `expenses` (DATABASE_DESIGN §55): hard deleted (§59). */
const expenseSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true, ref: "Wedding" },
    title: { type: String, required: true },
    amountPaise: { type: Number, required: true },
    currency: { type: String, enum: ["INR"], required: true, default: "INR" },
    /** YYYY-MM-DD (DECISIONS #39). */
    expenseDate: { type: String, required: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    eventId: { type: Schema.Types.ObjectId, ref: "Event" },
    vendorId: { type: Schema.Types.ObjectId, ref: "Vendor" },
    notes: String,
    createdByMembershipId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "WeddingMembership",
    },
  },
  { collection: "expenses", timestamps: true, strict: "throw" },
);

expenseSchema.index({ weddingId: 1, expenseDate: -1, createdAt: -1 });
expenseSchema.index({ weddingId: 1, category: 1 });
expenseSchema.index({ weddingId: 1, eventId: 1 });
expenseSchema.index({ weddingId: 1, vendorId: 1 });

export type ExpenseDocument = {
  _id: mongoose.Types.ObjectId;
  weddingId: mongoose.Types.ObjectId;
  title: string;
  amountPaise: number;
  currency: "INR";
  expenseDate: string;
  category: ExpenseCategory;
  eventId?: mongoose.Types.ObjectId;
  vendorId?: mongoose.Types.ObjectId;
  notes?: string;
  createdByMembershipId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  __v: number;
};

export const ExpenseModel: Model<ExpenseDocument> =
  (mongoose.models.Expense as Model<ExpenseDocument>) ??
  mongoose.model<ExpenseDocument>("Expense", expenseSchema);
