"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { AuthBanner } from "@/components/auth/auth-banner";
import { AuthField } from "@/components/auth/auth-field";
import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Icon } from "@/components/icons";
import { primaryClass } from "@/components/onboarding/buttons";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import {
  MEMBERS_DESCRIPTION,
  MEMBERS_TITLE,
  SettingsShell,
} from "@/components/settings/settings-shell";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { EMAIL_MAX } from "@/modules/auth/schemas";
import {
  type MemberView,
  type PendingInvitationView,
  inviteMemberSchema,
} from "@/modules/member-invitations/schemas";
import { ROLE_LABELS, type Role } from "@/modules/memberships/roles";

import { expiryLabel, formatJoined, initials } from "./member-format";
import { RolePicker } from "./role-picker";

/**
 * Settings → Wedding members (Stitch "Wedding Members", PRD 9.4, DECISIONS #27).
 * Admins invite, revoke, change roles and remove members (DECISIONS #28, #29);
 * Managers see the member list only.
 */

const ROW_ACTION_CLASS =
  "inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-fg-secondary transition-colors hover:text-fg disabled:cursor-not-allowed disabled:opacity-60";
const EMAIL_FAILED = "Couldn't send the invitation. Please try again.";
const AVATAR_TONES = [
  "bg-primary-tint text-fg",
  "bg-pending-bg text-pending-fg",
  "bg-done-bg text-done-fg",
];

type Notice = { tone: "success" | "info"; text: string } | { tone: "email-failed" } | null;
type Action =
  | { kind: "invite" }
  | { kind: "revoke"; invitation: PendingInvitationView }
  | { kind: "remove"; member: MemberView }
  | { kind: "role"; member: MemberView; role: Role };

export function MembersPanel({
  role,
  currentUserId,
  members: initialMembers,
  invitations: initialInvitations,
  timeZone,
  now,
}: {
  role: Role;
  currentUserId: string;
  members: MemberView[];
  invitations: PendingInvitationView[];
  timeZone: string;
  /** Server time (ISO) for expiry labels, so server and browser render alike. */
  now: string;
}) {
  const router = useRouter();
  const isAdmin = role === "ADMIN";
  const emailRef = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  const [members, setMembers] = useState(initialMembers);
  const [invitations, setInvitations] = useState(initialInvitations);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("MANAGER");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [pending, setPending] = useState<Action | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [lastAction, setLastAction] = useState<Action | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<PendingInvitationView | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<MemberView | null>(null);
  const [roleTarget, setRoleTarget] = useState<MemberView | null>(null);
  const [roleDraft, setRoleDraft] = useState<Role>("MANAGER");

  // Results show at the top of the page: bring them into view.
  const showing = notice !== null || failure !== null;
  useEffect(() => {
    if (!showing) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    noticeRef.current?.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [showing, notice, failure]);

  function clearMessages() {
    setNotice(null);
    setFailure(null);
  }

  /** Shared handling for 401/404 and banner failures. Returns true if handled. */
  function handleCommon(outcome: Exclude<Awaited<ReturnType<typeof submitAuth>>, { ok: true }>) {
    if (outcome.kind === "invalid-credentials") {
      router.replace(loginHref("expired"));
      return true;
    }
    if (outcome.kind === "server" && outcome.code === "FORBIDDEN") {
      // Their role changed while the page was open: show the current view.
      router.refresh();
      return true;
    }
    return false;
  }

  async function invite() {
    if (pending) return;
    const parsed = inviteMemberSchema.safeParse({ email, role: inviteRole });
    if (!parsed.success) {
      setEmailError(parsed.error.issues.find((i) => i.path[0] === "email")?.message);
      emailRef.current?.focus();
      return;
    }
    clearMessages();
    setLastAction({ kind: "invite" });
    setPending({ kind: "invite" });
    const outcome = await submitAuth<PendingInvitationView>(
      "/api/members/invitations",
      parsed.data,
    );
    setPending(null);

    if (outcome.ok) {
      setInvitations((list) => [outcome.data, ...list.filter((i) => i.id !== outcome.data.id)]);
      setEmail("");
      setNotice({ tone: "success", text: `Invitation sent to ${outcome.data.email}` });
      return;
    }
    if (handleCommon(outcome)) return;
    if (outcome.kind === "fields") {
      setEmailError(outcome.fieldErrors.email ?? Object.values(outcome.fieldErrors)[0]);
      emailRef.current?.focus();
      return;
    }
    if (outcome.kind === "not-found") return router.replace(ONBOARDING_HREF);
    if (outcome.kind === "server" && outcome.code === "EXTERNAL_SERVICE_ERROR") {
      setNotice({ tone: "email-failed" });
      return;
    }
    setFailure(outcome);
  }

  async function revoke(invitation: PendingInvitationView) {
    setConfirmRevoke(null);
    clearMessages();
    setLastAction({ kind: "revoke", invitation });
    setPending({ kind: "revoke", invitation });
    const outcome = await submitAuth(
      `/api/members/invitations/${invitation.id}`,
      {},
      fetch,
      "DELETE",
    );
    setPending(null);

    // Gone already (revoked elsewhere or accepted) counts as done here.
    if (outcome.ok || outcome.kind === "not-found") {
      setInvitations((list) => list.filter((i) => i.id !== invitation.id));
      setNotice({ tone: "success", text: "Invitation revoked" });
      return;
    }
    if (handleCommon(outcome)) return;
    if (outcome.kind === "fields") return setFailure({ kind: "server" });
    setFailure(outcome);
  }

  async function remove(member: MemberView) {
    setConfirmRemove(null);
    clearMessages();
    setLastAction({ kind: "remove", member });
    setPending({ kind: "remove", member });
    const outcome = await submitAuth(`/api/members/${member.membershipId}`, {}, fetch, "DELETE");
    setPending(null);

    // Gone already (removed by another Admin) counts as done here.
    if (outcome.ok || outcome.kind === "not-found") {
      setMembers((list) => list.filter((m) => m.membershipId !== member.membershipId));
      setNotice({ tone: "success", text: `${member.user.name} was removed from the wedding` });
      return;
    }
    if (handleCommon(outcome)) return;
    if (outcome.kind === "conflict" && outcome.code === "LAST_ADMIN") {
      setNotice({ tone: "info", text: "A wedding needs at least one Admin." });
      router.refresh();
      return;
    }
    if (outcome.kind === "fields") return setFailure({ kind: "server" });
    setFailure(outcome);
  }

  function openRoleDialog(member: MemberView) {
    setRoleDraft(member.role);
    setRoleTarget(member);
  }

  async function changeRole(member: MemberView, role: Role) {
    setRoleTarget(null);
    clearMessages();
    setLastAction({ kind: "role", member, role });
    setPending({ kind: "role", member, role });
    const outcome = await submitAuth<{ membershipId: string; role: Role }>(
      `/api/members/${member.membershipId}`,
      { role },
      fetch,
      "PATCH",
    );
    setPending(null);

    if (outcome.ok) {
      setMembers((list) =>
        list.map((m) => (m.membershipId === member.membershipId ? { ...m, role } : m)),
      );
      setNotice({
        tone: "success",
        text: `${member.user.name} is now ${role === "ADMIN" ? "an Admin" : "a Manager"}`,
      });
      return;
    }
    if (handleCommon(outcome)) return;
    if (outcome.kind === "conflict" && outcome.code === "LAST_ADMIN") {
      setNotice({ tone: "info", text: "A wedding needs at least one Admin." });
      router.refresh();
      return;
    }
    if (outcome.kind === "not-found") {
      // Removed by another Admin meanwhile.
      setMembers((list) => list.filter((m) => m.membershipId !== member.membershipId));
      setNotice({ tone: "info", text: `${member.user.name} is no longer a member` });
      return;
    }
    if (outcome.kind === "fields") return setFailure({ kind: "server" });
    setFailure(outcome);
  }

  function retry() {
    if (lastAction?.kind === "invite") void invite();
    else if (lastAction?.kind === "revoke") void revoke(lastAction.invitation);
    else if (lastAction?.kind === "remove") void remove(lastAction.member);
    else if (lastAction?.kind === "role") void changeRole(lastAction.member, lastAction.role);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void invite();
  }

  const sending = pending?.kind === "invite";
  const removingId = pending?.kind === "remove" ? pending.member.membershipId : null;
  const changingId = pending?.kind === "role" ? pending.member.membershipId : null;

  return (
    <SettingsShell title={MEMBERS_TITLE} description={MEMBERS_DESCRIPTION}>
      <div ref={noticeRef} className="flex scroll-mt-4 flex-col gap-4 empty:hidden">
        {notice?.tone === "success" || notice?.tone === "info" ? (
          <AuthBanner tone={notice.tone} onDismiss={() => setNotice(null)}>
            {notice.text}
          </AuthBanner>
        ) : null}
        {notice?.tone === "email-failed" ? (
          <AuthBanner
            tone="error"
            icon="mail"
            onDismiss={() => setNotice(null)}
            action={<RetryButton onClick={retry} />}
          >
            {EMAIL_FAILED}
          </AuthBanner>
        ) : null}
        {failure ? (
          <FailureBanner failure={failure} onDismiss={() => setFailure(null)} onRetry={retry} />
        ) : null}
      </div>

      {isAdmin ? (
        <Card title="Invite someone">
          <form
            onSubmit={onSubmit}
            noValidate
            aria-busy={sending || undefined}
            className="flex flex-col gap-4"
          >
            <AuthField
              ref={emailRef}
              label="Email address"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder="e.g. rahul@example.com"
              maxLength={EMAIL_MAX}
              readOnly={sending}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailError(undefined);
              }}
              error={emailError}
            />
            <RolePicker value={inviteRole} onChange={setInviteRole} disabled={sending} />
            <button type="submit" aria-disabled={sending || undefined} className={cn(primaryClass)}>
              {sending ? (
                <>
                  <Spinner size="sm" label={null} />
                  <span>Sending…</span>
                </>
              ) : (
                "Send invitation"
              )}
            </button>
          </form>
        </Card>
      ) : (
        <p className="flex items-center gap-2 rounded-xl border border-border bg-subtle p-4 text-sm text-fg-secondary">
          <Icon name="info" size={20} />
          <span>Only Admins can invite or manage members.</span>
        </p>
      )}

      <Card title={`Members (${members.length})`}>
        <ul className="flex flex-col divide-y divide-border">
          {members.map((member, index) => (
            <li
              key={member.membershipId}
              className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-center gap-4">
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-medium",
                    AVATAR_TONES[index % AVATAR_TONES.length],
                  )}
                >
                  {initials(member.user.name)}
                </span>
                <div className="flex min-w-0 flex-col">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-medium">{member.user.name}</span>
                    {member.user.id === currentUserId ? (
                      <span className="inline-flex items-center rounded-full border border-border bg-subtle px-2 py-0.5 text-xs text-fg-secondary">
                        You
                      </span>
                    ) : null}
                  </div>
                  <span className="truncate text-xs text-fg-secondary">{member.user.email}</span>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <RoleBadge role={member.role} />
                <span className="text-xs text-fg-secondary">
                  Joined {formatJoined(member.joinedAt, timeZone)}
                </span>
                {isAdmin && member.user.id !== currentUserId ? (
                  <div className="-mr-2 flex items-center">
                    <button
                      type="button"
                      onClick={() => openRoleDialog(member)}
                      disabled={pending !== null}
                      aria-label={`Change role for ${member.user.name}`}
                      className={ROW_ACTION_CLASS}
                    >
                      {changingId === member.membershipId ? (
                        <Spinner size="sm" label={null} />
                      ) : null}
                      {changingId === member.membershipId ? "Saving…" : "Change role"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemove(member)}
                      disabled={pending !== null}
                      aria-label={`Remove ${member.user.name} from the wedding`}
                      className={cn(ROW_ACTION_CLASS, "hover:text-error-fg")}
                    >
                      {removingId === member.membershipId ? (
                        <Spinner size="sm" label={null} />
                      ) : null}
                      {removingId === member.membershipId ? "Removing…" : "Remove"}
                    </button>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {isAdmin ? (
        <Card title={`Pending invitations (${invitations.length})`} className="mb-6">
          {invitations.length === 0 ? (
            <div className="flex flex-col gap-1 py-2 text-center">
              <p className="font-medium">No pending invitations</p>
              <p className="text-sm text-fg-secondary">Invite someone above to plan together.</p>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {invitations.map((invitation) => {
                const revoking =
                  pending?.kind === "revoke" && pending.invitation.id === invitation.id;
                return (
                  <li
                    key={invitation.id}
                    className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-all">{invitation.email}</span>
                        <RoleBadge role={invitation.role} />
                      </div>
                      {invitation.isExpired ? (
                        <span className="inline-flex w-fit items-center rounded-full bg-declined-bg px-2 py-0.5 text-xs font-medium text-declined-fg">
                          Expired
                        </span>
                      ) : (
                        <span className="text-xs text-fg-secondary">
                          {expiryLabel(invitation.expiresAt, now)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmRevoke(invitation)}
                      disabled={pending !== null}
                      aria-label={`Revoke invitation for ${invitation.email}`}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-fg-secondary transition-colors hover:text-error-fg disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {revoking ? <Spinner size="sm" label={null} /> : null}
                      {revoking ? "Revoking…" : "Revoke"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ) : null}

      {roleTarget ? (
        <ConfirmDialog
          title={`Change ${roleTarget.user.name}'s role`}
          body={`${roleTarget.user.name} is ${roleTarget.role === "ADMIN" ? "an Admin" : "a Manager"}. Admins can also invite, change roles and remove members.`}
          cancelLabel="Cancel"
          confirmLabel="Save role"
          confirmDisabled={roleDraft === roleTarget.role}
          onCancel={() => setRoleTarget(null)}
          onConfirm={() => void changeRole(roleTarget, roleDraft)}
        >
          <RolePicker value={roleDraft} onChange={setRoleDraft} idPrefix="change-role" />
        </ConfirmDialog>
      ) : null}

      {confirmRemove ? (
        <ConfirmDialog
          title={`Remove ${confirmRemove.user.name}?`}
          body={`${confirmRemove.user.name} (${confirmRemove.user.email}) will lose access to this wedding straight away. You can invite them again later.`}
          cancelLabel="Keep member"
          confirmLabel="Remove"
          onCancel={() => setConfirmRemove(null)}
          onConfirm={() => void remove(confirmRemove)}
        />
      ) : null}

      {confirmRevoke ? (
        <ConfirmDialog
          title="Revoke invitation?"
          body={`${confirmRevoke.email} won't be able to use this invitation link.`}
          cancelLabel="Keep invitation"
          confirmLabel="Revoke"
          onCancel={() => setConfirmRevoke(null)}
          onConfirm={() => void revoke(confirmRevoke)}
        />
      ) : null}
    </SettingsShell>
  );
}

function Card({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 lg:p-8",
        className,
      )}
    >
      <h2 className="font-heading text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function RoleBadge({ role }: { role: Role }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        role === "ADMIN" ? "bg-primary-tint text-fg" : "bg-subtle text-fg-secondary",
      )}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}

function RetryButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-10 items-center self-start rounded-lg border border-error-fg bg-surface px-4 text-sm font-medium text-error-fg transition-colors hover:bg-subtle"
    >
      Try again
    </button>
  );
}
