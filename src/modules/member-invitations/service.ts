import "server-only";

import { Types } from "mongoose";

import { getServerEnv } from "@/config/env";
import { getPublicEnv } from "@/config/public-env";
import { normalizeEmail, type PublicUser } from "@/modules/auth/schemas";
import {
  findMembershipByUserId,
  changeRoleKeepingAnAdmin,
  removeMembershipKeepingAnAdmin,
  isMemberOfWedding,
  listMembersWithUsers,
} from "@/modules/memberships/repository";
import type { Role } from "@/modules/memberships/roles";
import { findUserByEmail, findUserById, isDuplicateKeyError } from "@/modules/users/repository";
import { defaultWeddingTitle } from "@/modules/weddings/schemas";
import {
  type CurrentWedding,
  NO_WEDDING_MESSAGE,
  getCurrentWedding,
} from "@/modules/weddings/service";
import { findWeddingById } from "@/modules/weddings/repository";
import { generateToken, hashToken } from "@/server/auth/tokens";
import { getEmailService } from "@/server/email";
import { AppError } from "@/server/http/app-error";
import { logger } from "@/server/logging/logger";
import { enforceRateLimits } from "@/server/rate-limit/rate-limiter";

import { memberInvitationEmail } from "./email";
import type { InvitationDocument } from "./model";
import {
  acceptInvitationAtomically,
  createInvitation,
  deleteInvitation,
  findInvitationByTokenHash,
  findPendingInvitation,
  hasUsableInvitationForEmail,
  listPendingInvitations,
  revokeInvitation,
} from "./repository";
import {
  ALREADY_INVITED_MESSAGE,
  ALREADY_MEMBER_MESSAGE,
  type InviteMemberInput,
  type MemberView,
  type PendingInvitationView,
  type PublicInvitationView,
} from "./schemas";

/**
 * Wedding members and invitations (PRD 9.4, API_DESIGN §21–§26,
 * SYSTEM_DESIGN §18–§20, DECISIONS #27). The wedding always comes from the
 * caller's membership; only Admins invite or revoke.
 */

export const INVITE_RATE_LIMITS = {
  /** Stops a wedding being used to send bulk email. */
  perWedding: { scope: "member-invite:wedding", limit: 20, windowSeconds: 60 * 60 },
  /** Public look-ups of invitation links per IP. */
  viewPerIp: { scope: "member-invite-view:ip", limit: 60, windowSeconds: 15 * 60 },
  /** Accept attempts per user (guessing tokens is hopeless, but cheap to cap). */
  acceptPerUser: { scope: "member-accept:user", limit: 20, windowSeconds: 15 * 60 },
} as const;

export const ADMIN_ONLY_MESSAGE = "Only Admins can invite or manage members.";
export const EMAIL_MISMATCH_CODE = "INVITATION_EMAIL_MISMATCH";

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

async function requireCurrent(user: PublicUser): Promise<CurrentWedding> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  return current;
}

function requireAdmin(current: CurrentWedding) {
  if (current.role !== "ADMIN") throw new AppError("FORBIDDEN", ADMIN_ONLY_MESSAGE);
}

function weddingTitle(wedding: { title?: string; brideName: string; groomName: string }) {
  return wedding.title ?? defaultWeddingTitle(wedding.brideName, wedding.groomName);
}

/** GET /api/members: Admins and Managers can view (API_DESIGN §21, DECISIONS #27). */
export async function listMembers(
  user: PublicUser,
): Promise<{ role: CurrentWedding["role"]; members: MemberView[] }> {
  const current = await requireCurrent(user);
  const rows = await listMembersWithUsers(current.wedding._id);
  return {
    role: current.role,
    members: rows.map((row) => ({
      membershipId: row._id.toString(),
      user: {
        id: row.user?._id.toString() ?? "",
        name: row.user?.name ?? "Deleted account",
        email: row.user?.email ?? "",
      },
      role: row.role,
      joinedAt: new Date(row.joinedAt).toISOString(),
    })),
  };
}

export function toPendingView(invitation: InvitationDocument, now: Date): PendingInvitationView {
  return {
    id: invitation._id.toString(),
    email: invitation.email,
    role: invitation.role,
    status: "PENDING",
    expiresAt: invitation.expiresAt.toISOString(),
    isExpired: invitation.expiresAt <= now,
  };
}

/** GET /api/members/invitations: Admin only (API_DESIGN §23). */
export async function listInvitations(
  user: PublicUser,
  now = new Date(),
): Promise<PendingInvitationView[]> {
  const current = await requireCurrent(user);
  requireAdmin(current);
  const invitations = await listPendingInvitations(current.wedding._id);
  return invitations.map((invitation) => toPendingView(invitation, now));
}

/**
 * POST /api/members/invitations (API_DESIGN §22). Creates the invitation and
 * emails it straight away. If the email can't be sent the invitation is
 * removed, so no link exists that nobody received (DECISIONS #27).
 */
export async function inviteMember(
  user: PublicUser,
  input: InviteMemberInput,
  now = new Date(),
): Promise<PendingInvitationView> {
  const current = await requireCurrent(user);
  requireAdmin(current);
  const { wedding } = current;
  await enforceRateLimits([[INVITE_RATE_LIMITS.perWedding, wedding._id.toString()]], now);

  const emailNormalized = normalizeEmail(input.email);

  // Already a member of *this* wedding. Membership elsewhere is only checked
  // on accept, so Admins never learn about other weddings.
  const existingUser = await findUserByEmail(emailNormalized);
  if (existingUser && (await isMemberOfWedding(existingUser._id, wedding._id))) {
    throw fieldConflict("ALREADY_MEMBER", ALREADY_MEMBER_MESSAGE);
  }

  const pending = await findPendingInvitation(wedding._id, emailNormalized);
  if (pending) {
    if (pending.expiresAt > now) throw fieldConflict("INVITATION_PENDING", ALREADY_INVITED_MESSAGE);
    // An expired invitation doesn't block a new one (DECISIONS #27).
    await revokeInvitation(pending._id, wedding._id, now);
  }

  const env = getServerEnv();
  const token = generateToken();
  let invitation: InvitationDocument;
  try {
    invitation = await createInvitation({
      weddingId: wedding._id,
      email: input.email.trim(),
      emailNormalized,
      role: input.role,
      tokenHash: hashToken(token),
      invitedByUserId: new Types.ObjectId(user.id),
      expiresAt: new Date(now.getTime() + env.MEMBER_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
    });
  } catch (error) {
    // Two Admins inviting the same email at once: the partial unique index wins.
    if (isDuplicateKeyError(error))
      throw fieldConflict("INVITATION_PENDING", ALREADY_INVITED_MESSAGE);
    throw error;
  }

  const link = `${getPublicEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/join/${token}`;
  const email = memberInvitationEmail({
    inviterName: user.name,
    weddingTitle: weddingTitle(wedding),
    weddingDate: wedding.weddingDate,
    role: input.role,
    link,
    expiresInDays: env.MEMBER_INVITE_TTL_DAYS,
  });
  try {
    await getEmailService().send({ to: invitation.email, ...email, category: "member-invitation" });
  } catch (error) {
    await deleteInvitation(invitation._id).catch(() => undefined);
    if (!(error instanceof AppError)) {
      logger.error("member_invitation.email_failed", { category: "member-invitation" });
    }
    throw new AppError("EXTERNAL_SERVICE_ERROR");
  }

  return toPendingView(invitation, now);
}

/** DELETE /api/members/invitations/:id (API_DESIGN §24). Another wedding's invitation is a 404. */
export async function revokeMemberInvitation(
  user: PublicUser,
  invitationId: Types.ObjectId,
  now = new Date(),
): Promise<{ id: string; status: "REVOKED" }> {
  const current = await requireCurrent(user);
  requireAdmin(current);
  if (!(await revokeInvitation(invitationId, current.wedding._id, now))) {
    throw new AppError("NOT_FOUND", "Invitation not found");
  }
  return { id: invitationId.toString(), status: "REVOKED" };
}

export const LAST_ADMIN_MESSAGE = "A wedding needs at least one Admin.";
export const CANNOT_REMOVE_SELF_MESSAGE = "You can't remove yourself from the wedding.";

/**
 * DELETE /api/members/:membershipId (API_DESIGN §28, DECISIONS #28). Admin
 * only; a member of another wedding is a 404. The removed person keeps their
 * account and session but loses access at once (their next request finds no
 * membership).
 */
export async function removeMember(
  user: PublicUser,
  membershipId: Types.ObjectId,
  now = new Date(),
): Promise<{ membershipId: string; removed: true }> {
  const current = await requireCurrent(user);
  requireAdmin(current);
  const own = await findMembershipByUserId(new Types.ObjectId(user.id));
  if (own?._id.equals(membershipId)) {
    throw new AppError("CANNOT_REMOVE_SELF", CANNOT_REMOVE_SELF_MESSAGE, { status: 400 });
  }
  const result = await removeMembershipKeepingAnAdmin(membershipId, current.wedding._id, now);
  if (result === "not-found") throw new AppError("NOT_FOUND", "Member not found");
  if (result === "last-admin")
    throw new AppError("LAST_ADMIN", LAST_ADMIN_MESSAGE, { status: 409 });
  return { membershipId: membershipId.toString(), removed: true };
}

export const CANNOT_CHANGE_OWN_ROLE_MESSAGE = "You can't change your own role.";

/**
 * PATCH /api/members/:membershipId (API_DESIGN §27, DECISIONS #29). Admin
 * only; only other members (PRD: "change another member's role"); never
 * leaves the wedding without an Admin. Setting the current role is a no-op.
 */
export async function changeMemberRole(
  user: PublicUser,
  membershipId: Types.ObjectId,
  role: Role,
  now = new Date(),
): Promise<{ membershipId: string; role: Role }> {
  const current = await requireCurrent(user);
  requireAdmin(current);
  const own = await findMembershipByUserId(new Types.ObjectId(user.id));
  if (own?._id.equals(membershipId)) {
    throw new AppError("CANNOT_CHANGE_OWN_ROLE", CANNOT_CHANGE_OWN_ROLE_MESSAGE, { status: 400 });
  }
  const result = await changeRoleKeepingAnAdmin(membershipId, current.wedding._id, role, now);
  if (result === "not-found") throw new AppError("NOT_FOUND", "Member not found");
  if (result === "last-admin")
    throw new AppError("LAST_ADMIN", LAST_ADMIN_MESSAGE, { status: 409 });
  return { membershipId: membershipId.toString(), role };
}

// ─── The person invited ──────────────────────────────────────────────────────

export type InvitationLookup =
  | { state: "valid"; invitation: InvitationDocument; view: PublicInvitationView }
  | { state: "invalid" }
  | { state: "expired" }
  | { state: "accepted" };

/**
 * What a /join/<token> link points to. Revoked, unknown and malformed tokens
 * all look the same ("invalid"), and only a usable invitation reveals any
 * wedding details (API_DESIGN §25).
 */
export async function lookupInvitation(token: string, now = new Date()): Promise<InvitationLookup> {
  if (!TOKEN_SHAPE.test(token)) return { state: "invalid" };
  const invitation = await findInvitationByTokenHash(hashToken(token));
  if (!invitation || invitation.status === "REVOKED") return { state: "invalid" };
  if (invitation.status === "ACCEPTED") return { state: "accepted" };
  if (invitation.expiresAt <= now) return { state: "expired" };

  const wedding = await findWeddingById(invitation.weddingId);
  if (!wedding) return { state: "invalid" };
  const inviter = await findUserById(invitation.invitedByUserId);
  return {
    state: "valid",
    invitation,
    view: {
      email: invitation.email,
      role: invitation.role,
      invitedByName: inviter?.name ?? "A family member",
      wedding: {
        title: weddingTitle(wedding),
        brideName: wedding.brideName,
        groomName: wedding.groomName,
        weddingDate: wedding.weddingDate,
        place: wedding.location?.formattedAddress ?? null,
      },
    },
  };
}

/** GET /api/public/member-invitations/:token (API_DESIGN §25). */
export async function getPublicInvitation(
  token: string,
  now = new Date(),
): Promise<PublicInvitationView> {
  const lookup = await lookupInvitation(token, now);
  if (lookup.state === "valid") return lookup.view;
  throw lookupError(lookup.state);
}

function lookupError(state: "invalid" | "expired" | "accepted") {
  if (state === "expired") return new AppError("TOKEN_EXPIRED", "This invitation has expired");
  if (state === "accepted") {
    return new AppError("INVITATION_ALREADY_ACCEPTED", "This invitation has already been used", {
      status: 409,
    });
  }
  return new AppError("INVALID_TOKEN", "This invitation link isn't valid");
}

/**
 * POST /api/member-invitations/:token/accept (API_DESIGN §26). The token is
 * the proof of inbox access (emails aren't verified), and the signed-in
 * account must use the invited email.
 */
export async function acceptInvitation(
  user: PublicUser,
  token: string,
  now = new Date(),
): Promise<{ weddingId: string; role: InvitationDocument["role"] }> {
  await enforceRateLimits([[INVITE_RATE_LIMITS.acceptPerUser, user.id]], now);
  const lookup = await lookupInvitation(token, now);
  if (lookup.state !== "valid") throw lookupError(lookup.state);
  const { invitation } = lookup;

  if (normalizeEmail(user.email) !== invitation.emailNormalized) {
    throw new AppError(EMAIL_MISMATCH_CODE, "This invitation is for a different email address", {
      status: 403,
    });
  }

  const userId = new Types.ObjectId(user.id);
  if (await findMembershipByUserId(userId)) throw alreadyHasWedding();

  let accepted: boolean;
  try {
    accepted = await acceptInvitationAtomically(invitation, userId, now);
  } catch (error) {
    // The unique userId index: a membership was created meanwhile.
    if (isDuplicateKeyError(error)) throw alreadyHasWedding();
    throw error;
  }
  if (!accepted) {
    // Accepted by a concurrent request, revoked or expired just now.
    const again = await lookupInvitation(token, now);
    throw lookupError(again.state === "valid" ? "invalid" : again.state);
  }
  return { weddingId: invitation.weddingId.toString(), role: invitation.role };
}

/** For the onboarding banner: does a usable invitation exist for this account's email? */
export async function hasPendingInvitation(user: PublicUser, now = new Date()): Promise<boolean> {
  return hasUsableInvitationForEmail(normalizeEmail(user.email), now);
}

function fieldConflict(code: string, message: string) {
  return new AppError(code, message, { status: 409, details: { email: message } });
}

function alreadyHasWedding() {
  return new AppError("ALREADY_HAS_WEDDING", "You already belong to a wedding.", { status: 409 });
}
