import "server-only";

import type { Types } from "mongoose";

import { connectToDatabase } from "@/server/db/mongoose";

import { UserModel, type UserDocument } from "./model";

/**
 * Users are not wedding-owned data, so these lookups are by account identity
 * (normalized email or the session's userId), never by client-supplied IDs.
 */

export async function findUserByEmail(emailNormalized: string): Promise<UserDocument | null> {
  await connectToDatabase();
  return UserModel.findOne({ emailNormalized }).lean<UserDocument>().exec();
}

export async function findUserById(id: Types.ObjectId): Promise<UserDocument | null> {
  await connectToDatabase();
  return UserModel.findOne({ _id: id }).lean<UserDocument>().exec();
}

export async function createUser(input: {
  name: string;
  email: string;
  emailNormalized: string;
  passwordHash: string;
}): Promise<UserDocument> {
  await connectToDatabase();
  const user = await UserModel.create(input);
  return user.toObject<UserDocument>();
}

/** Removes an account that was just created but couldn't be signed in (review finding #4). */
export async function deleteUserById(id: Types.ObjectId): Promise<void> {
  await connectToDatabase();
  await UserModel.deleteOne({ _id: id }).exec();
}

/** MongoDB duplicate-key error (E11000), e.g. two signups racing for one email. */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}
