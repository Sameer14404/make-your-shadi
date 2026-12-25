import { z } from "zod";

import { emailSchema } from "@/modules/auth/schemas";
import { ROLES, type Role } from "@/modules/memberships/roles";

/**
 * Wedding member invitations (API_DESIGN §21–§26, DECISIONS #27). Shared by
 * the API and the members page, so the browser shows the server's messages.
 */

export const inviteMemberSchema = z.strictObject({
  email: emailSchema,
  role: z.enum(ROLES, { error: "Choose a role" }),
});

export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;

export const ALREADY_MEMBER_MESSAGE = "This person is already a member";
export const ALREADY_INVITED_MESSAGE = "An invitation is already pending for this email";
export const EMAIL_FAILED_MESSAGE = "Couldn't send the invitation. Please try again.";

/** GET /api/members row (API_DESIGN §21). */
export type MemberView = {
  membershipId: string;
  user: { id: string; name: string; email: string };
  role: Role;
  joinedAt: string;
};

/** A pending invitation as the Admin sees it (API_DESIGN §22–§23). */
export type PendingInvitationView = {
  id: string;
  email: string;
  role: Role;
  status: "PENDING";
  expiresAt: string;
  /** Pending but past its expiry (DATABASE_DESIGN §28 derives this). */
  isExpired: boolean;
};

/** What the /join page needs about a usable invitation (API_DESIGN §25). */
export type PublicInvitationView = {
  email: string;
  role: Role;
  invitedByName: string;
  wedding: {
    title: string;
    brideName: string;
    groomName: string;
    weddingDate: string;
    place: string | null;
  };
};

/** PATCH /api/members/:membershipId (API_DESIGN §27). */
export const changeRoleSchema = z.strictObject({
  role: z.enum(ROLES, { error: "Choose a role" }),
});
export type ChangeRoleInput = z.infer<typeof changeRoleSchema>;
