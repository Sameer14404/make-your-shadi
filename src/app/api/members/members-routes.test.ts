import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EmailMessage } from "@/server/email/email-service";

const sent: EmailMessage[] = [];
const emailBehaviour = { fail: false };
vi.mock("@/server/email", () => ({
  getEmailService: () => ({
    send: async (message: EmailMessage) => {
      if (emailBehaviour.fail) throw new Error("provider down");
      sent.push(message);
      return { providerMessageId: `msg-${sent.length}` };
    },
  }),
}));

import { InvitationModel } from "@/modules/member-invitations/model";
import { MembershipModel } from "@/modules/memberships/model";
import {
  changeRoleKeepingAnAdmin,
  removeMembershipKeepingAnAdmin,
} from "@/modules/memberships/repository";

import { apiRequest, cookieFrom, setupTestDatabase } from "../../../../tests/helpers/test-database";
import { GET as meGet } from "../auth/me/route";
import { POST as signupPost } from "../auth/signup/route";
import { POST as acceptPost } from "../member-invitations/[token]/accept/route";
import { GET as publicGet } from "../public/member-invitations/[token]/route";
import { POST as createWedding } from "../wedding/route";

import { DELETE as removeDelete, PATCH as rolePatch } from "./[membershipId]/route";
import { DELETE as revokeDelete } from "./invitations/[invitationId]/route";
import { GET as invitationsGet, POST as invitePost } from "./invitations/route";
import { GET as membersGet } from "./route";

setupTestDatabase();

beforeEach(() => {
  sent.length = 0;
  emailBehaviour.fail = false;
});

let count = 0;
async function signup(email?: string, name = "Person") {
  count += 1;
  const response = await signupPost(
    apiRequest("/api/auth/signup", {
      body: { name, email: email ?? `user${count}@example.com`, password: "strong-password" },
      ip: `10.2.${Math.floor(count / 200)}.${count % 200}`,
    }),
    {},
  );
  expect(response.status).toBe(201);
  return cookieFrom(response);
}

async function adminWithWedding(name = "Akshay Saini", brideName = "Princi") {
  const cookie = await signup(undefined, name);
  const response = await createWedding(
    apiRequest("/api/wedding", {
      body: {
        brideName,
        groomName: "Akshay",
        weddingDate: "2099-02-14",
        location: { formattedAddress: "Dehradun, Uttarakhand" },
      },
      cookie,
    }),
    {},
  );
  expect(response.status).toBe(201);
  const { data } = await response.json();
  return { cookie, weddingId: new Types.ObjectId(data.id as string) };
}

const invite = (cookie: string | undefined, body: unknown, origin?: string) =>
  invitePost(
    apiRequest("/api/members/invitations", { body, cookie, ...(origin ? { origin } : {}) }),
    {},
  );
const listInvites = (cookie?: string) =>
  invitationsGet(apiRequest("/api/members/invitations", { method: "GET", cookie }), {});
const listMembers = (cookie?: string) =>
  membersGet(apiRequest("/api/members", { method: "GET", cookie }), {});
const revoke = (cookie: string | undefined, invitationId: string) =>
  revokeDelete(
    apiRequest(`/api/members/invitations/${invitationId}`, { method: "DELETE", cookie }),
    {
      params: Promise.resolve({ invitationId }),
    },
  );
const view = (token: string, cookie?: string) =>
  publicGet(apiRequest(`/api/public/member-invitations/${token}`, { method: "GET", cookie }), {
    params: Promise.resolve({ token }),
  });
const accept = (cookie: string | undefined, token: string) =>
  acceptPost(apiRequest(`/api/member-invitations/${token}/accept`, { body: {}, cookie }), {
    params: Promise.resolve({ token }),
  });

/** The raw token from the most recent invitation email, as the recipient would click it. */
function tokenFromEmail(): string {
  const message = sent.at(-1);
  const match = message?.text.match(/\/join\/([A-Za-z0-9_-]{43})/);
  if (!match) throw new Error("No invitation link in the email");
  return match[1];
}

async function invited(email = "rahul@example.com", role = "MANAGER") {
  const admin = await adminWithWedding();
  const response = await invite(admin.cookie, { email, role });
  expect(response.status).toBe(201);
  return { ...admin, token: tokenFromEmail(), invitation: (await response.json()).data };
}

const remove = (cookie: string | undefined, membershipId: string, origin?: string) =>
  removeDelete(
    apiRequest(`/api/members/${membershipId}`, {
      method: "DELETE",
      cookie,
      ...(origin ? { origin } : {}),
    }),
    { params: Promise.resolve({ membershipId }) },
  );

const changeRole = (
  cookie: string | undefined,
  membershipId: string,
  body: unknown,
  origin?: string,
) =>
  rolePatch(
    apiRequest(`/api/members/${membershipId}`, {
      method: "PATCH",
      cookie,
      body,
      ...(origin ? { origin } : {}),
    }),
    { params: Promise.resolve({ membershipId }) },
  );

async function membershipIdOf(cookie: string) {
  const me = await (await meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {})).json();
  const membership = await MembershipModel.findOne({
    userId: new Types.ObjectId(me.data.user.id as string),
  }).lean();
  return membership!._id.toString();
}

async function addManager(weddingId: Types.ObjectId, role: "MANAGER" | "ADMIN" = "MANAGER") {
  const cookie = await signup();
  const me = await (await meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {})).json();
  await MembershipModel.create({
    userId: new Types.ObjectId(me.data.user.id as string),
    weddingId,
    role,
    joinedAt: new Date(),
  });
  return cookie;
}

describe("POST /api/members/invitations", () => {
  it("creates a pending invitation and emails a one-time link", async () => {
    const { cookie } = await adminWithWedding();
    const response = await invite(cookie, { email: "  Rahul@Example.com ", role: "MANAGER" });
    expect(response.status).toBe(201);
    const { data } = await response.json();
    expect(data).toEqual({
      id: expect.stringMatching(/^[a-f0-9]{24}$/),
      email: "Rahul@Example.com",
      role: "MANAGER",
      status: "PENDING",
      expiresAt: expect.any(String),
      isExpired: false,
    });
    const days = (new Date(data.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "Rahul@Example.com", category: "member-invitation" });
    expect(sent[0].subject).toBe("Akshay Saini invited you to plan Akshay ❤️ Princi's wedding");
    expect(sent[0].html).toContain("Accept invitation");
    expect(sent[0].text).toContain("14 February 2099");

    // Only the HMAC is stored, never the raw token.
    const token = tokenFromEmail();
    const stored = await InvitationModel.findOne().lean();
    expect(stored?.emailNormalized).toBe("rahul@example.com");
    expect(stored?.tokenHash).not.toContain(token);
    expect(JSON.stringify(data)).not.toContain(token);
  });

  it("escapes names in the email", async () => {
    const { cookie } = await adminWithWedding("<b>Evil</b>", "<script>x</script>");
    await invite(cookie, { email: "rahul@example.com", role: "ADMIN" });
    expect(sent[0].html).not.toContain("<script>x</script>");
    expect(sent[0].html).toContain("&lt;script&gt;");
    expect(sent[0].text).toContain("as an Admin");
  });

  it("rejects an email that is already a member", async () => {
    const { cookie } = await adminWithWedding();
    const me = await (
      await meGet(apiRequest("/api/auth/me", { method: "GET", cookie }), {})
    ).json();
    const response = await invite(cookie, {
      email: me.data.user.email.toUpperCase(),
      role: "MANAGER",
    });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatchObject({
      code: "ALREADY_MEMBER",
      details: { email: "This person is already a member" },
    });
    expect(sent).toHaveLength(0);
  });

  it("rejects a second pending invitation for the same email", async () => {
    const { cookie } = await adminWithWedding();
    await invite(cookie, { email: "rahul@example.com", role: "MANAGER" });
    const response = await invite(cookie, { email: "RAHUL@example.com", role: "ADMIN" });
    expect(response.status).toBe(409);
    expect((await response.json()).error.details).toEqual({
      email: "An invitation is already pending for this email",
    });
  });

  it("lets an expired invitation be replaced", async () => {
    const { cookie } = await adminWithWedding();
    await invite(cookie, { email: "rahul@example.com", role: "MANAGER" });
    await InvitationModel.updateOne({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await invite(cookie, { email: "rahul@example.com", role: "MANAGER" })).status).toBe(
      201,
    );
    const statuses = (await InvitationModel.find().sort({ createdAt: 1 }).lean()).map(
      (i) => i.status,
    );
    expect(statuses).toEqual(["REVOKED", "PENDING"]);
  });

  it("removes the invitation when the email can't be sent", async () => {
    const { cookie } = await adminWithWedding();
    emailBehaviour.fail = true;
    const response = await invite(cookie, { email: "rahul@example.com", role: "MANAGER" });
    expect(response.status).toBe(503);
    // 5xx messages stay generic; the page words it from the code.
    expect((await response.json()).error.code).toBe("EXTERNAL_SERVICE_ERROR");
    expect(await InvitationModel.countDocuments()).toBe(0);

    emailBehaviour.fail = false;
    expect((await invite(cookie, { email: "rahul@example.com", role: "MANAGER" })).status).toBe(
      201,
    );
  });

  it("validates the email and role", async () => {
    const { cookie } = await adminWithWedding();
    const response = await invite(cookie, { email: "not-an-email", role: "OWNER" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.details).toMatchObject({
      email: "Enter a valid email address",
      role: "Choose a role",
    });
  });

  it("rejects a client-supplied weddingId", async () => {
    const { cookie } = await adminWithWedding();
    const body = {
      email: "rahul@example.com",
      role: "MANAGER",
      weddingId: new Types.ObjectId().toString(),
    };
    expect((await invite(cookie, body)).status).toBe(400);
  });

  it("is Admin only", async () => {
    const { weddingId } = await adminWithWedding();
    const manager = await addManager(weddingId);
    const response = await invite(manager, { email: "rahul@example.com", role: "MANAGER" });
    expect(response.status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  it("needs a wedding, a session and a same-origin request", async () => {
    expect((await invite(await signup(), { email: "a@b.co", role: "MANAGER" })).status).toBe(404);
    expect((await invite(undefined, { email: "a@b.co", role: "MANAGER" })).status).toBe(401);
    const { cookie } = await adminWithWedding();
    expect(
      (await invite(cookie, { email: "a@b.co", role: "MANAGER" }, "https://evil.example")).status,
    ).toBe(403);
  });

  it("limits invitations per wedding", async () => {
    const { cookie } = await adminWithWedding();
    for (let i = 0; i < 20; i++) {
      expect(
        (await invite(cookie, { email: `guest${i}@example.com`, role: "MANAGER" })).status,
      ).toBe(201);
    }
    expect((await invite(cookie, { email: "one-more@example.com", role: "MANAGER" })).status).toBe(
      429,
    );
  });
});

describe("GET /api/members/invitations and DELETE …/:invitationId", () => {
  it("lists pending invitations, marking expired ones", async () => {
    const { cookie } = await adminWithWedding();
    await invite(cookie, { email: "rahul@example.com", role: "MANAGER" });
    await invite(cookie, { email: "meera@example.com", role: "ADMIN" });
    await InvitationModel.updateOne(
      { emailNormalized: "rahul@example.com" },
      { $set: { expiresAt: new Date(0) } },
    );
    const { data } = await (await listInvites(cookie)).json();
    expect(data.map((i: { email: string; isExpired: boolean }) => [i.email, i.isExpired])).toEqual([
      ["meera@example.com", false],
      ["rahul@example.com", true],
    ]);
  });

  it("revokes, so the link stops working", async () => {
    const { cookie, token, invitation } = await invited();
    const response = await revoke(cookie, invitation.id);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ id: invitation.id, status: "REVOKED" });
    expect((await listInvites(cookie).then((r) => r.json())).data).toEqual([]);
    expect((await view(token)).status).toBe(400);
    expect((await revoke(cookie, invitation.id)).status).toBe(404);
  });

  it("keeps each wedding's invitations to itself", async () => {
    const a = await invited();
    const b = await adminWithWedding("Kabir", "Riya");
    expect((await listInvites(b.cookie).then((r) => r.json())).data).toEqual([]);
    expect((await revoke(b.cookie, a.invitation.id)).status).toBe(404);
    expect((await InvitationModel.findById(a.invitation.id).lean())?.status).toBe("PENDING");
  });

  it("is Admin only and validates the id", async () => {
    const { cookie, weddingId, invitation } = await invited();
    const manager = await addManager(weddingId);
    expect((await listInvites(manager)).status).toBe(403);
    expect((await revoke(manager, invitation.id)).status).toBe(403);
    expect((await revoke(cookie, "not-an-id")).status).toBe(400);
  });
});

describe("GET /api/members", () => {
  it("lists members with name, email and role for Admins and Managers", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const manager = await addManager(weddingId);
    for (const who of [cookie, manager]) {
      const { data } = await (await listMembers(who)).json();
      expect(data).toHaveLength(2);
      expect(data[0]).toMatchObject({ role: "ADMIN", user: { name: "Akshay Saini" } });
      expect(data[1]).toMatchObject({ role: "MANAGER" });
      expect(JSON.stringify(data)).not.toContain("passwordHash");
    }
  });

  it("never shows another wedding's members", async () => {
    await adminWithWedding("Akshay Saini");
    const b = await adminWithWedding("Kabir", "Riya");
    const { data } = await (await listMembers(b.cookie)).json();
    expect(data.map((m: { user: { name: string } }) => m.user.name)).toEqual(["Kabir"]);
  });
});

describe("the invitation link", () => {
  it("shows the invitation to anyone with the link", async () => {
    const { token } = await invited();
    const response = await view(token);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({
      email: "rahul@example.com",
      role: "MANAGER",
      invitedByName: "Akshay Saini",
      wedding: {
        title: "Akshay ❤️ Princi",
        brideName: "Princi",
        groomName: "Akshay",
        weddingDate: "2099-02-14",
        place: "Dehradun, Uttarakhand",
      },
      requiresLogin: true,
    });
  });

  it("reports invalid, expired and used links without wedding details", async () => {
    expect((await (await view("x".repeat(43))).json()).error.code).toBe("INVALID_TOKEN");
    expect((await (await view("short")).json()).error.code).toBe("INVALID_TOKEN");

    const { token } = await invited();
    await InvitationModel.updateOne({}, { $set: { expiresAt: new Date(0) } });
    const expired = await view(token);
    expect(expired.status).toBe(400);
    expect(JSON.stringify(await expired.json())).not.toContain("Princi");
  });

  it("a new account with the invited email joins the wedding", async () => {
    const { token, weddingId } = await invited();
    const rahul = await signup("RAHUL@example.com");
    expect((await (await view(token, rahul)).json()).data.requiresLogin).toBe(false);

    const response = await accept(rahul, token);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({
      weddingId: weddingId.toString(),
      role: "MANAGER",
    });

    const me = await (
      await meGet(apiRequest("/api/auth/me", { method: "GET", cookie: rahul }), {})
    ).json();
    expect(me.data).toMatchObject({
      membership: { role: "MANAGER" },
      wedding: { id: weddingId.toString() },
    });
    expect((await InvitationModel.findOne().lean())?.status).toBe("ACCEPTED");

    // The same link can't be used again.
    const again = await view(token);
    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe("INVITATION_ALREADY_ACCEPTED");
  });

  it("refuses a different email", async () => {
    const { token } = await invited();
    const response = await accept(await signup("priya@example.com"), token);
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("INVITATION_EMAIL_MISMATCH");
    expect(await MembershipModel.countDocuments()).toBe(1);
  });

  it("refuses someone who already belongs to a wedding", async () => {
    const { token } = await invited("kabir@example.com");
    const kabir = await signup("kabir@example.com");
    await createWedding(
      apiRequest("/api/wedding", {
        body: {
          brideName: "Riya",
          groomName: "Kabir",
          weddingDate: "2099-05-01",
          location: { formattedAddress: "Jaipur" },
        },
        cookie: kabir,
      }),
      {},
    );
    const response = await accept(kabir, token);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("ALREADY_HAS_WEDDING");
    expect((await InvitationModel.findOne().lean())?.status).toBe("PENDING");
  });

  it("refuses expired and revoked invitations", async () => {
    const first = await invited();
    const rahul = await signup("rahul@example.com");
    await InvitationModel.updateOne({}, { $set: { expiresAt: new Date(0) } });
    expect((await (await accept(rahul, first.token)).json()).error.code).toBe("TOKEN_EXPIRED");

    const second = await invited("meera@example.com");
    await revoke(second.cookie, second.invitation.id);
    expect(
      (await (await accept(await signup("meera@example.com"), second.token)).json()).error.code,
    ).toBe("INVALID_TOKEN");
  });

  it("joins only once under a double click", async () => {
    const { token } = await invited();
    const rahul = await signup("rahul@example.com");
    const statuses = (await Promise.all([accept(rahul, token), accept(rahul, token)])).map(
      (r) => r.status,
    );
    expect(statuses.sort()).toEqual([200, 409]);
    expect(await MembershipModel.countDocuments()).toBe(2);
  });

  it("requires sign-in to accept", async () => {
    const { token } = await invited();
    expect((await accept(undefined, token)).status).toBe(401);
  });
});

describe("DELETE /api/members/:membershipId", () => {
  it("removes a member, who loses access at once but keeps their account", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const manager = await addManager(weddingId);
    const id = await membershipIdOf(manager);

    const response = await remove(cookie, id);
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ membershipId: id, removed: true });

    const me = await (
      await meGet(apiRequest("/api/auth/me", { method: "GET", cookie: manager }), {})
    ).json();
    expect(me.data).toMatchObject({ membership: null, wedding: null });
    expect((await listMembers(manager)).status).toBe(404);
    expect((await (await listMembers(cookie)).json()).data).toHaveLength(1);
  });

  it("lets a removed member be invited and join again", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const rahul = await signup("rahul@example.com");
    await MembershipModel.create({
      userId: new Types.ObjectId(
        (
          await (
            await meGet(apiRequest("/api/auth/me", { method: "GET", cookie: rahul }), {})
          ).json()
        ).data.user.id,
      ),
      weddingId,
      role: "MANAGER",
      joinedAt: new Date(),
    });
    await remove(cookie, await membershipIdOf(rahul));
    expect((await invite(cookie, { email: "rahul@example.com", role: "MANAGER" })).status).toBe(
      201,
    );
    expect((await accept(rahul, tokenFromEmail())).status).toBe(200);
  });

  it("removes another Admin while one remains", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const second = await addManager(weddingId, "ADMIN");
    expect((await remove(cookie, await membershipIdOf(second))).status).toBe(200);
  });

  it("never removes yourself", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    await addManager(weddingId, "ADMIN");
    const response = await remove(cookie, await membershipIdOf(cookie));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("CANNOT_REMOVE_SELF");
  });

  it("never removes the last Admin", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const id = new Types.ObjectId(await membershipIdOf(cookie));
    expect(await removeMembershipKeepingAnAdmin(id, weddingId, new Date())).toBe("last-admin");
    expect(await MembershipModel.countDocuments({ weddingId, role: "ADMIN" })).toBe(1);
  });

  it("keeps an Admin when two Admins remove each other at the same moment", async () => {
    const a = await adminWithWedding();
    const b = await addManager(a.weddingId, "ADMIN");
    const [idA, idB] = [await membershipIdOf(a.cookie), await membershipIdOf(b)];
    const statuses = (await Promise.all([remove(a.cookie, idB), remove(b, idA)])).map(
      (r) => r.status,
    );
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(await MembershipModel.countDocuments({ weddingId: a.weddingId, role: "ADMIN" })).toBe(1);
  });

  it("is Admin only", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const manager = await addManager(weddingId);
    expect((await remove(manager, await membershipIdOf(cookie))).status).toBe(403);
    expect(await MembershipModel.countDocuments({ weddingId })).toBe(2);
  });

  it("treats another wedding's member as not found", async () => {
    const a = await adminWithWedding();
    const b = await adminWithWedding("Kabir", "Riya");
    const bManager = await addManager(b.weddingId);
    expect((await remove(a.cookie, await membershipIdOf(bManager))).status).toBe(404);
    expect(await MembershipModel.countDocuments({ weddingId: b.weddingId })).toBe(2);
  });

  it("validates the id and needs a session and a same-origin request", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const manager = await addManager(weddingId);
    const id = await membershipIdOf(manager);
    expect((await remove(cookie, "not-an-id")).status).toBe(400);
    expect((await remove(undefined, id)).status).toBe(401);
    expect((await remove(cookie, id, "https://evil.example")).status).toBe(403);
    expect((await remove(cookie, new Types.ObjectId().toString())).status).toBe(404);
  });
});

describe("PATCH /api/members/:membershipId", () => {
  it("makes a Manager an Admin, who can then manage members", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const manager = await addManager(weddingId);
    const id = await membershipIdOf(manager);
    expect((await listInvites(manager)).status).toBe(403);

    const response = await changeRole(cookie, id, { role: "ADMIN" });
    expect(response.status).toBe(200);
    expect((await response.json()).data).toEqual({ membershipId: id, role: "ADMIN" });
    expect((await listInvites(manager)).status).toBe(200);
  });

  it("makes another Admin a Manager while one Admin remains", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const second = await addManager(weddingId, "ADMIN");
    const id = await membershipIdOf(second);
    expect((await changeRole(cookie, id, { role: "MANAGER" })).status).toBe(200);
    expect((await MembershipModel.findById(id).lean())!.role).toBe("MANAGER");
    expect((await listInvites(second)).status).toBe(403);
  });

  it("treats the current role as done", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const id = await membershipIdOf(await addManager(weddingId));
    const response = await changeRole(cookie, id, { role: "MANAGER" });
    expect(response.status).toBe(200);
  });

  it("never changes your own role", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    await addManager(weddingId, "ADMIN");
    const response = await changeRole(cookie, await membershipIdOf(cookie), { role: "MANAGER" });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("CANNOT_CHANGE_OWN_ROLE");
  });

  it("never demotes the last Admin", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const id = new Types.ObjectId(await membershipIdOf(cookie));
    expect(await changeRoleKeepingAnAdmin(id, weddingId, "MANAGER", new Date())).toBe("last-admin");
    expect(await MembershipModel.countDocuments({ weddingId, role: "ADMIN" })).toBe(1);
  });

  it("keeps an Admin when two Admins demote each other at the same moment", async () => {
    const a = await adminWithWedding();
    const b = await addManager(a.weddingId, "ADMIN");
    const [idA, idB] = [await membershipIdOf(a.cookie), await membershipIdOf(b)];
    await Promise.all([
      changeRole(a.cookie, idB, { role: "MANAGER" }),
      changeRole(b, idA, { role: "MANAGER" }),
    ]);
    expect(await MembershipModel.countDocuments({ weddingId: a.weddingId, role: "ADMIN" })).toBe(1);
  });

  it("is Admin only", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const manager = await addManager(weddingId);
    expect(
      (await changeRole(manager, await membershipIdOf(cookie), { role: "MANAGER" })).status,
    ).toBe(403);
    expect(
      (await changeRole(manager, await membershipIdOf(manager), { role: "ADMIN" })).status,
    ).toBe(403);
    expect(await MembershipModel.countDocuments({ weddingId, role: "ADMIN" })).toBe(1);
  });

  it("treats another wedding's member as not found", async () => {
    const a = await adminWithWedding();
    const b = await adminWithWedding("Kabir", "Riya");
    const bManager = await addManager(b.weddingId);
    const id = await membershipIdOf(bManager);
    expect((await changeRole(a.cookie, id, { role: "ADMIN" })).status).toBe(404);
    expect((await MembershipModel.findById(id).lean())!.role).toBe("MANAGER");
  });

  it("validates the body, the id, the session and the origin", async () => {
    const { cookie, weddingId } = await adminWithWedding();
    const id = await membershipIdOf(await addManager(weddingId));
    expect((await changeRole(cookie, id, { role: "OWNER" })).status).toBe(400);
    expect((await changeRole(cookie, id, { role: "ADMIN", weddingId: "x" })).status).toBe(400);
    expect((await changeRole(cookie, id, {})).status).toBe(400);
    expect((await changeRole(cookie, "not-an-id", { role: "ADMIN" })).status).toBe(400);
    expect((await changeRole(undefined, id, { role: "ADMIN" })).status).toBe(401);
    expect((await changeRole(cookie, id, { role: "ADMIN" }, "https://evil.example")).status).toBe(
      403,
    );
  });
});
